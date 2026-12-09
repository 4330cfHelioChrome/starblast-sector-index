// Fetch Starblast server list from the public status endpoint (Node 18+).
const URL = 'https://starblast.io/simstatus.json';

async function loadServers() {
  const res = await fetch(URL);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();

  // Flatten: [{location, systems: [...]}, ...] -> one array of sectors
  return data.flatMap(zone =>
    zone.systems.map(s => ({
      location: zone.location,
      name: s.name,
      id: s.id,
      mode: s.mode,
      players: s.players,
      open: s.open,
      time: s.time, // seconds since sector started
      criminality: s.criminal_activity,
      modId: s.mod_id,
      link: `https://starblast.io/#${s.id}`,
    }))
  );
}

if (require.main === module) {
  loadServers()
    .then(list => {
      for (const s of list) {
        const m = Math.floor(s.time / 60);
        console.log(`[${s.location}] ${s.name} | ${s.mode} | ${s.players} players | ${m}m | ${s.link}`);
      }
      console.log(`Total: ${list.length} sectors`);
    })
    .catch(err => console.error('Failed:', err.message));
}

module.exports = { loadServers };
