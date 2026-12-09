// Which modding mod is officially running right now.
//
// starblast.io/modsinfo.json lists the mods in rotation with `active_duration` (hours). The rotation is
// anchored to the Unix epoch: mods run one after another in list order, and the cycle repeats.
// (Same logic as Bhpsngum's "Starblast Modding Space Mods - Live Statistics".)
const URL = 'https://starblast.io/modsinfo.json';

// The file wraps the mod list: the list is element 0. Accept a bare list too.
function extractList(data) {
  if (Array.isArray(data)) return Array.isArray(data[0]) ? data[0] : data;
  if (data && Array.isArray(data[0])) return data[0];
  return [];
}

function computeRotation(data, nowMs) {
  const mods = extractList(data).map(m => ({
    ...m,
    // the Prototypes entry has no id in the file but uses "prototypes" in simstatus.json
    mod_id: m.mod_id === 'none' && m.title === 'Starblast Prototypes' ? 'prototypes' : m.mod_id,
  }));
  const slots = mods.filter(m => m.active && !m.featured && Number(m.active_duration) > 0);
  const cycle = slots.reduce((a, m) => a + m.active_duration * 3600e3, 0);
  if (!cycle) return null;

  const pos = nowMs % cycle;
  let acc = 0, current = null, next = null, untilNext = null;
  slots.forEach((m, i) => {
    const end = acc + m.active_duration * 3600e3;
    if (current === null && pos >= acc && pos < end) {
      current = m.mod_id;
      next = slots[(i + 1) % slots.length].mod_id;
      untilNext = end - pos;
    }
    acc = end;
  });
  // an unmapped id ("none") can never match simstatus.json, so treat the rotation as unknown
  if (current === null || current === 'none' || !current) return null;

  const featured = mods.filter(m => m.active && m.featured && m.mod_id).map(m => m.mod_id);
  // featured (event) mods are not part of the cycle; keep their sectors too rather than guess
  return { current, next, untilNextMs: untilNext, featured, allowed: new Set([current, ...featured]) };
}

// The raw file, or null when it cannot be read.
async function loadModsInfo() {
  try {
    const res = await fetch(URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e) {
    console.warn('modsinfo.json unavailable:', e.message);
    return null;
  }
}

// Returns null when the file cannot be read or understood, so callers fall back to counting everything.
async function loadRotation(nowMs = Date.now()) {
  const data = await loadModsInfo();
  if (!data) return null;
  const rot = computeRotation(data, nowMs);
  if (!rot) console.warn('modsinfo.json: no usable rotation. Sample:', JSON.stringify(data).slice(0, 300));
  return rot;
}

module.exports = { loadModsInfo, loadRotation, computeRotation };
