// Build the static site: fetch server list -> dist/data.json, copy index.html.
const fs = require('fs');
const { loadServers } = require('./serverload');

(async () => {
  const servers = await loadServers();
  fs.mkdirSync('dist', { recursive: true });
  fs.writeFileSync('dist/data.json', JSON.stringify({ updated: new Date().toISOString(), servers }));
  fs.copyFileSync('index.html', 'dist/index.html');
  console.log(`Wrote ${servers.length} sectors`);
})().catch(err => { console.error('Build failed:', err.message); process.exit(1); });
