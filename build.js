// Build the static site: fetch server list -> dist/data.json,
// append a snapshot to dist/history.json (carried over from the live site), copy index.html, style.css and images/.
const fs = require('fs');
const { loadZones, flatten } = require('./serverload');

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

function makeSnapshot(zones, servers, now) {
  // r = all listed sectors per region, rm = the modding subset (base modes = r - rm).
  // Modding mods rotate, so trends must be readable with modding split out.
  const snap = { t: now, r: {}, rm: {}, m: {} };
  for (const z of zones) {
    const own = servers.filter(s => s.location === z.location && !s.unlisted);
    const mod = own.filter(s => s.mode === 'modding');
    snap.r[z.location] = [own.reduce((a, s) => a + s.players, 0), own.length];
    snap.rm[z.location] = [mod.reduce((a, s) => a + s.players, 0), mod.length];
  }
  for (const s of servers) {
    if (s.unlisted) continue; // custom games skew statistics
    const key = s.mode === 'modding' && s.modId ? s.modId : s.mode;
    const cur = snap.m[key] || [0, 0];
    snap.m[key] = [cur[0] + s.players, cur[1] + 1];
  }
  return snap;
}

(async () => {
  const zones = await loadZones();
  const servers = flatten(zones);
  const now = Math.floor(Date.now() / 1000);

  let snaps = await loadHistory();
  snaps = snaps.filter(x => x.t >= now - KEEP_SECONDS);
  const last = snaps[snaps.length - 1];
  if (!last || now - last.t >= MIN_GAP) snaps.push(makeSnapshot(zones, servers, now));

  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync('dist/data.json', JSON.stringify({
    updated: new Date().toISOString(),
    zones: zones.map(z => ({ location: z.location, address: z.address })),
    servers,
  }));
  fs.writeFileSync('dist/history.json', JSON.stringify({ v: 1, snaps }));
  // Version the stylesheet URL so browsers never keep an old copy after a deploy.
  const html = fs.readFileSync('index.html', 'utf8').replace('href="style.css"', `href="style.css?v=${now}"`);
  fs.writeFileSync('dist/index.html', html);
  fs.copyFileSync('style.css', 'dist/style.css');
  fs.cpSync('images', 'dist/images', { recursive: true }); // every image in images/ is published
  console.log(`Wrote ${servers.length} sectors, ${snaps.length} snapshots`);
})().catch(err => { console.error('Build failed:', err.message); process.exit(1); });
