const test = require('node:test');
const assert = require('node:assert/strict');
const { makeSnapshot, addDailySample, cleanOldSnapshots, pruneDays } = require('../build');
const { computeRotation } = require('../rotation');

const H = 3600;
const info = [[
  { mod_id: 'rumble', active: true, active_duration: 4 },
  { mod_id: 'ctf', active: true, active_duration: 4 },
  { mod_id: 'none', title: 'Starblast Prototypes', active: true, active_duration: 8 },
]];
const sector = (over) => ({ location: 'America', name: 'S', id: 1, mode: 'team', players: 10, unlisted: false, modId: undefined, ...over });
const zones = [{ location: 'America', current_players: 100 }, { location: 'Europe' }];
const servers = [
  sector({ players: 30 }),
  sector({ mode: 'modding', modId: 'ctf', players: 20 }),
  sector({ mode: 'modding', modId: 'rumble', players: 3 }),          // stray while ctf is running
  sector({ mode: 'team', players: 50, unlisted: true }),            // custom game
  sector({ location: 'Europe', mode: 'survival', players: 4 }),
];
const ctfNow = computeRotation(info, 5 * H * 1000);

test('snapshot leaves out custom games and stray mod sectors', () => {
  const s = makeSnapshot(zones, servers, 100, ctfNow);
  assert.deepEqual(s.r.America, [50, 2]);        // 30 team + 20 ctf
  assert.deepEqual(s.rm.America, [20, 1]);
  assert.deepEqual(s.m, { team: [30, 1], ctf: [20, 1], survival: [4, 1] });
  assert.equal(s.cur, 'ctf');
});

test('without a known rotation every listed modding sector counts', () => {
  const s = makeSnapshot(zones, servers, 100, null);
  assert.deepEqual(s.m.rumble, [3, 1]);
  assert.equal(s.cur, undefined);
});

test('daily sample: totals, regions (with fallback to the sector sum) and per mode/mod', () => {
  const days = {};
  const m1 = makeSnapshot(zones, servers, 100, ctfNow).m;
  addDailySample(days, 1_000_000, zones, servers, m1, 50);
  const day = Object.keys(days)[0];
  assert.deepEqual(days[day].t, [104, 104, 104]);                  // 100 (current_players) + 4 (Europe sector sum)
  assert.deepEqual(days[day].r.Europe, [4, 4]);
  assert.deepEqual(days[day].m.ctf, [20, 20, 1, 1]);
  // a second sample the same day, with ctf absent
  addDailySample(days, 1_000_100, [{ location: 'America', current_players: 60 }], [], { team: [10, 1] }, 40);
  assert.equal(days[day].n, 2);
  assert.deepEqual(days[day].t, [164, 104, 60]);
  assert.deepEqual(days[day].m.ctf, [20, 20, 1, 1]);                // untouched: not running in sample 2
  assert.deepEqual(days[day].m.team, [40, 30, 2, 2]);
  // players inside listed sectors are kept separately (and are smaller than the server total)
  assert.deepEqual(days[day].l, [90, 50, 40, 2]);
});

test('daily sample without a listed-sector figure leaves l alone (days recorded before it existed)', () => {
  const days = {};
  addDailySample(days, 1_000_000, zones, servers, {});
  assert.equal(Object.values(days)[0].l, undefined);
  addDailySample(days, 1_000_100, zones, servers, {}, 70);
  assert.deepEqual(Object.values(days)[0].l, [70, 70, 70, 1]);
  assert.equal(Object.values(days)[0].n, 2);                        // n still counts every sample
});

test('daily samples on different UTC days go to different entries', () => {
  const days = {};
  addDailySample(days, Date.UTC(2026, 0, 1, 23, 59) / 1000, zones, servers, {});
  addDailySample(days, Date.UTC(2026, 0, 2, 0, 1) / 1000, zones, servers, {});
  assert.deepEqual(Object.keys(days).sort(), ['2026-01-01', '2026-01-02']);
});

test('old snapshots: stray mod entries are deleted, region totals are flagged, and it is idempotent', () => {
  const snaps = [
    { t: 5 * H, r: { America: [60, 3] }, rm: { America: [30, 2] }, m: { ctf: [27, 1], rumble: [3, 1], team: [30, 1] } },
    { t: 1 * H, r: { America: [40, 2] }, rm: { America: [10, 1] }, m: { rumble: [10, 1], team: [30, 1] } },
  ];
  cleanOldSnapshots(snaps, info);
  assert.deepEqual(snaps[0].m, { ctf: [27, 1], team: [30, 1] });
  assert.equal(snaps[0].x, 1);
  assert.equal(snaps[0].cur, 'ctf');
  assert.equal(snaps[1].x, undefined);                              // nothing to remove
  assert.equal(snaps[1].cur, 'rumble');
  const before = JSON.stringify(snaps);
  cleanOldSnapshots(snaps, info);
  assert.equal(JSON.stringify(snaps), before);
});

test('old snapshots: if no mod entry matches the computed mod the schedule is not trusted', () => {
  const snap = { t: 10 * H, r: { America: [50, 3] }, rm: { America: [20, 2] }, m: { ctf: [15, 1], rumble: [5, 1], team: [30, 1] } };
  cleanOldSnapshots([snap], info);                                   // 10h is the prototypes slot
  assert.deepEqual(snap.m, { ctf: [15, 1], rumble: [5, 1], team: [30, 1] });
  assert.equal(snap.cur, undefined);
});

test('addDailySample adds up every zone entry of a region', () => {
  const days = {};
  const zones = [{ location: 'Asia', current_players: 57 }, { location: 'Asia', current_players: 5 }, { location: 'Europe', current_players: 10 }];
  const total = addDailySample(days, 1_000_000, zones, [], {}, 0);
  assert.equal(total, 72);
  assert.deepEqual(Object.values(days)[0].r.Asia, [62, 62]);
});

test('pruneDays keeps only the newest days', () => {
  const days = { '2020-01-01': {}, '2020-01-02': {}, '2020-01-03': {} };
  assert.equal(pruneDays(days, 2), 1);
  assert.deepEqual(Object.keys(days), ['2020-01-02', '2020-01-03']);
});
