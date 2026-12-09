// Build the static site: fetch server list -> dist/data.json, copy index.html.
const fs = require('fs');
const { loadServers } = require('./serverload');

// Mod id -> name map from the public mods info file (best effort).
async function loadModNames() {
  try {
    const res = await fetch('https://starblast.io/modsinfo.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    console.log('modsinfo sample:', JSON.stringify(data).slice(0, 400));
    const map = {};
    if (Array.isArray(data)) data.forEach(m => { if (m && m.id) map[m.id] = m.name; });
    else Object.entries(data).forEach(([id, m]) => { map[id] = typeof m === 'string' ? m : m && m.name; });
    return map;
  } catch (e) {
    console.warn('modsinfo failed:', e.message);
    return {};
  }
}

(async () => {
  const [servers, mods] = await Promise.all([loadServers(), loadModNames()]);
  servers.forEach(s => { if (s.modId) s.modName = mods[s.modId] || null; });
  console.log('unmapped modIds:', [...new Set(servers.filter(s => s.modId && !s.modName).map(s => s.modId))].join(','));
  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync('dist/data.json', JSON.stringify({ updated: new Date().toISOString(), servers }));
  fs.copyFileSync('index.html', 'dist/index.html');
  console.log(`Wrote ${servers.length} sectors`);
})().catch(err => { console.error('Build failed:', err.message); process.exit(1); });
