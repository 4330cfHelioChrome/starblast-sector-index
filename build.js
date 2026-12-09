// Build the static site: fetch server list -> dist/data.json, copy index.html.
const fs = require('fs');
const { loadServers } = require('./serverload');

(async () => {
  const servers = await loadServers();
  // Debug: show raw modding entries
  const raw = await (await fetch('https://starblast.io/simstatus.json')).json();
  const mod = raw.flatMap(z => z.systems).filter(x => x.mode === 'modding');
  console.log('raw modding sample:', JSON.stringify(mod.slice(0, 3)));
  console.log('modding total:', mod.length, 'with mod_id:', mod.filter(x => x.mod_id).length);
  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync('dist/data.json', JSON.stringify({ updated: new Date().toISOString(), servers }));
  fs.copyFileSync('index.html', 'dist/index.html');
  console.log(`Wrote ${servers.length} sectors`);
})().catch(err => { console.error('Build failed:', err.message); process.exit(1); });
