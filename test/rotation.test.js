const test = require('node:test');
const assert = require('node:assert/strict');
const { computeRotation } = require('../rotation');

const H = 3600e3;
const info = [[
  { mod_id: 'rumble', active: true, active_duration: 4 },
  { mod_id: 'ctf', active: true, active_duration: 4 },
  { mod_id: 'none', title: 'Starblast Prototypes', active: true, active_duration: 8 },
  { mod_id: 'racing', active: false, active_duration: 4 },        // inactive: not in the cycle
  { mod_id: 'megarumble', active: true, active_duration: 2, featured: true }, // event: outside the cycle
]];

test('picks the mod whose slot contains the time (cycle = 16h from the epoch)', () => {
  const at = h => computeRotation(info, h * H);
  assert.equal(at(0).current, 'rumble');
  assert.equal(at(3.99).current, 'rumble');
  assert.equal(at(4).current, 'ctf');
  assert.equal(at(8).current, 'prototypes');   // "none" + Starblast Prototypes is mapped
  assert.equal(at(15.99).current, 'prototypes');
  assert.equal(at(16).current, 'rumble');      // wraps around
  assert.equal(at(20).current, 'ctf');
});

test('reports the next mod and the time left', () => {
  const r = computeRotation(info, 5 * H);
  assert.equal(r.next, 'prototypes');
  assert.equal(r.untilNextMs, 3 * H);
});

test('featured mods are allowed alongside the current one, inactive ones are not', () => {
  const r = computeRotation(info, 5 * H);
  assert.deepEqual([...r.allowed].sort(), ['ctf', 'megarumble']);
  assert.ok(!r.allowed.has('racing'));
});

test('accepts a bare list as well as the wrapped one', () => {
  assert.equal(computeRotation(info[0], 0).current, 'rumble');
});

test('returns null for unusable input instead of guessing', () => {
  assert.equal(computeRotation(null, 0), null);
  assert.equal(computeRotation({ nope: 1 }, 0), null);
  assert.equal(computeRotation([[]], 0), null);
  // an unmapped id can never match simstatus.json
  assert.equal(computeRotation([[{ mod_id: 'none', title: 'Something else', active: true, active_duration: 4 }]], 0), null);
});
