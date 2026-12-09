// Build the static site: fetch server list -> dist/data.json,
// append a snapshot to dist/history.json (carried over from the live site), copy index.html, style.css, images/ and vendor/.
// Which modding mod is running comes from rotation.js.
const fs = require('fs');
const { loadZones, flatten } = require('./serverload');
const { loadModsInfo, computeRotation } = require('./rotation');

const REPO = process.env.GITHUB_REPOSITORY || '4330cfHelioChrome/starblast-sector-index';
const [owner, repo] = REPO.split('/');
const SITE = `https://${owner.toLowerCase()}.github.io/${repo}/`;
const KEEP_SECONDS = 14 * 24 * 3600;
const MIN_GAP = 120; // seconds between snapshots

// Previous history from the deployed site. 404 = first run; anything else aborts
// the build so a transient error can never wipe the history.
async function loadHistory() {
  const res = await fetch(`${SITE}history.json?_=${Date.now()}`);
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`history.json HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data.snaps) ? data.snaps : [];
}

// Only one modding mod is officially running at a time, but small leftover sectors of other mods can
// still show up. When the current mod is known, those strays are left out of every statistic.
// Long-term record: one entry per UTC day, kept forever (a few hundred bytes a day), carried over from
// the live site just like history.json. Entry = {
//   n: samples, t: [sum, peak, min] of total players, r: { region: [sum, peak] },
//   l: [sum, peak, min, samples] of the players inside the listed sectors (what the History tab counts).
//      t is the server's own total (current_players) and is larger: it also counts players who are not in any
//      listed sector. l has its own sample count because days recorded before it existed do not have it.
//   m: { mode or mod id: [sum of players, peak, samples it was running in, sum of sectors] } }.
// Averages: total = sum / n; a mode or mod = sum / samples it was running in (so rotating mods are
// not diluted by the hours they were unavailable).
async function loadDaily() {
  const res = await fetch(`${SITE}daily.json?_=${Date.now()}`);
  if (res.status === 404) return {};
  if (!res.ok) throw new Error(`daily.json HTTP ${res.status}`);
  const data = await res.json();
  return data && typeof data.days === 'object' && data.days ? data.days : {};
}

// "Concurrent players" = everyone online, custom games included. Uses the per-region total from
// simstatus.json (current_players) and falls back to summing the sectors if it is missing.
function addDailySample(days, now, zones, servers, modes, listed) {
  const day = new Date(now * 1000).toISOString().slice(0, 10);
  const per = {};
  let total = 0;
  // A region can have several zone entries (separate servers, e.g. one for modding), so add them up per region.
  for (const loc of new Set(zones.map(z => z.location))) {
    const own = zones.filter(z => z.location === loc);
    const sum = servers.filter(s => s.location === loc).reduce((a, s) => a + s.players, 0);
    per[loc] = own.every(z => Number.isFinite(z.current_players)) ? own.reduce((a, z) => a + z.current_players, 0) : sum;
    total += per[loc];
  }
  const d = days[day] || (days[day] = { n: 0, t: [0, 0, total], r: {} });
  d.n++;
  d.t[0] += total; d.t[1] = Math.max(d.t[1], total); d.t[2] = Math.min(d.t[2], total);
  for (const [loc, v] of Object.entries(per)) {
    const r = d.r[loc] || (d.r[loc] = [0, 0]);
    r[0] += v; r[1] = Math.max(r[1], v);
  }
  if (Number.isFinite(listed)) {
    const l = d.l || (d.l = [0, 0, listed, 0]);
    l[0] += listed; l[1] = Math.max(l[1], listed); l[2] = Math.min(l[2], listed); l[3]++;
  }
  d.m = d.m || {};
  for (const [key, [players, sectors]] of Object.entries(modes || {})) {
    const e = d.m[key] || (d.m[key] = [0, 0, 0, 0]);
    e[0] += players; e[1] = Math.max(e[1], players); e[2]++; e[3] += sectors;
  }
  return total;
}

const BASE_MODES = new Set(['team', 'survival', 'deathmatch', 'invasion']);

// Snapshots taken before stray mod sectors were filtered still list every mod seen at the time.
// Work out which mod was officially running at each snapshot's own time and delete the other mods'
// entries from `m`. Region totals (r, rm) cannot be corrected because they are not split by mod, so such
// snapshots are flagged `x` and skipped by the modding / all views (the base view is unaffected: modding
// cancels out of r - rm). Snapshots already carrying `cur` are done and left alone.
function cleanOldSnapshots(snaps, info) {
  let cleaned = 0, removed = 0, skipped = 0;
  for (const s of snaps) {
    if (s.cur !== undefined) continue;
    const rot = computeRotation(info, s.t * 1000);
    if (!rot) { skipped++; continue; }
    const modKeys = Object.keys(s.m).filter(k => !BASE_MODES.has(k));
    // same safety net as live builds: if no mod entry matches the computed one, do not trust the schedule
    if (modKeys.length && !modKeys.some(k => rot.allowed.has(k))) { skipped++; continue; }
    const stray = modKeys.filter(k => !rot.allowed.has(k));
    for (const k of stray) delete s.m[k];
    if (stray.length) { s.x = 1; cleaned++; removed += stray.length; }
    s.cur = rot.current;
  }
  if (cleaned || skipped) console.log(`History cleanup: removed ${removed} stray mod entries from ${cleaned} snapshot(s); ${skipped} left unchanged`);
}

function makeSnapshot(zones, servers, now, rotation) {
  const counted = s => !s.unlisted && (s.mode !== 'modding' || !rotation || rotation.allowed.has(s.modId));
  // r = counted sectors per region, rm = the modding subset (base modes = r - rm).
  // Modding mods rotate, so trends must be readable with modding split out.
  const snap = { t: now, r: {}, rm: {}, m: {} };
  if (rotation) snap.cur = rotation.current;
  for (const z of zones) {
    const own = servers.filter(s => s.location === z.location && counted(s));
    const mod = own.filter(s => s.mode === 'modding');
    snap.r[z.location] = [own.reduce((a, s) => a + s.players, 0), own.length];
    snap.rm[z.location] = [mod.reduce((a, s) => a + s.players, 0), mod.length];
  }
  for (const s of servers) {
    if (!counted(s)) continue; // custom games and stray mod sectors skew statistics
    const key = s.mode === 'modding' && s.modId ? s.modId : s.mode;
    const cur = snap.m[key] || [0, 0];
    snap.m[key] = [cur[0] + s.players, cur[1] + 1];
  }
  return snap;
}

async function main() {
  const zones = await loadZones();
  const servers = flatten(zones);
  const now = Math.floor(Date.now() / 1000);

  const info = await loadModsInfo();
  let rotation = info && computeRotation(info, Date.now());
  if (info && !rotation) console.warn('modsinfo.json: no usable rotation');
  // Safety net: if modding sectors exist but none belong to the computed current mod, the schedule or
  // the ids do not match reality. Count everything instead of silently dropping all modding data.
  const modding = servers.filter(s => !s.unlisted && s.mode === 'modding');
  if (rotation && modding.length && !modding.some(s => rotation.allowed.has(s.modId))) {
    console.warn(`Rotation mismatch: computed ${rotation.current}, but live modding sectors are ` +
      [...new Set(modding.map(s => s.modId))].join(', ') + '. Counting all modding sectors.');
    rotation = null;
  }
  if (rotation) {
    const stray = servers.filter(s => !s.unlisted && s.mode === 'modding' && !rotation.allowed.has(s.modId));
    console.log(`Current mod: ${rotation.current} (next: ${rotation.next}); ignoring ${stray.length} stray modding sector(s)` +
      (stray.length ? `: ${stray.map(s => `${s.name}/${s.modId}`).join(', ')}` : ''));
  } else {
    console.log('Current mod unknown: counting all modding sectors');
  }

  // Diagnostic: the three different ways of counting players, so differences between charts can be explained.
  {
    const sum = list => list.reduce((a, s) => a + s.players, 0);
    const cp = zones.map(z => z.current_players);
    const cpTotal = cp.every(Number.isFinite) ? cp.reduce((a, b) => a + b, 0) : null;
    console.log(`Player counts: current_players total ${cpTotal}; all sectors ${sum(servers)}; listed sectors only ${sum(servers.filter(s => !s.unlisted))}` +
      `; unlisted ${servers.filter(s => s.unlisted).length} sector(s) with ${sum(servers.filter(s => s.unlisted))} players`);
    for (const z of zones) {                                     // per region, to see where the two counts disagree
      const own = servers.filter(s => s.location === z.location);
      const part = f => { const l = own.filter(f); return `${l.length} sector(s)/${sum(l)}`; };
      console.log(`  ${z.location}: current_players ${z.current_players}; sectors ${part(() => true)}; open ${part(s => s.open !== false)}; closed ${part(s => s.open === false)}; ` +
        `modding ${part(s => s.mode === 'modding')}; survival-flag ${part(s => s.survival)}; fields on zone: ${Object.keys(z).filter(k => k !== 'systems').join(',')}`);
    }
  }

  let snaps = await loadHistory();
  const days = await loadDaily();
  snaps = snaps.filter(x => x.t >= now - KEEP_SECONDS);
  if (info) cleanOldSnapshots(snaps, info);
  const last = snaps[snaps.length - 1];
  if (!last || now - last.t >= MIN_GAP) {
    const snap = makeSnapshot(zones, servers, now, rotation);
    snaps.push(snap);
    const inSectors = Object.values(snap.r).reduce((a, [players]) => a + players, 0);   // same figure the History tab shows
    const total = addDailySample(days, now, zones, servers, snap.m, inSectors);   // same spacing rule, so rapid rebuilds do not skew the average
    const fromField = zones.every(z => Number.isFinite(z.current_players));
    console.log(`Concurrent players: ${total} via ${fromField ? 'current_players' : 'sector sum (current_players missing)'}, ${Object.keys(days).length} day(s) recorded`);
  }

  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync('dist/data.json', JSON.stringify({
    updated: new Date().toISOString(),
    zones: zones.map(z => ({ location: z.location, address: z.address, current_players: Number.isFinite(z.current_players) ? z.current_players : null })),
    rotation: rotation && { current: rotation.current, next: rotation.next, featured: rotation.featured },
    servers,
  }));
  fs.writeFileSync('dist/history.json', JSON.stringify({ v: 1, snaps }));
  fs.writeFileSync('dist/daily.json', JSON.stringify({ v: 1, days }));
  // Version the stylesheet URL so browsers never keep an old copy after a deploy.
  const html = fs.readFileSync('index.html', 'utf8').replace('href="style.css"', `href="style.css?v=${now}"`);
  fs.writeFileSync('dist/index.html', html);
  fs.copyFileSync('style.css', 'dist/style.css');
  fs.cpSync('images', 'dist/images', { recursive: true }); // every image in images/ is published
  fs.cpSync('vendor', 'dist/vendor', { recursive: true }); // Chart.js, served from this site
  console.log(`Wrote ${servers.length} sectors, ${snaps.length} snapshots`);
}

module.exports = { makeSnapshot, addDailySample, cleanOldSnapshots };
if (require.main === module) main().catch(err => { console.error('Build failed:', err.message); process.exit(1); });
