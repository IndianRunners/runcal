import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dogOf } from '../lib/dog.js';
import { whereAt, wallOf, paintWall, WALL } from '../lib/routes.js';

const STOPS = JSON.parse(readFileSync(new URL('../data/journey.json', import.meta.url)));
const at = (km) => { const w = whereAt(km, STOPS); return [w.at.name, w.next?.name ?? null]; };
assert.deepEqual(at(0), ['Srinagar', 'Jammu']);
assert.deepEqual(at(149), ['Srinagar', 'Jammu']);
assert.deepEqual(at(150), ['Jammu', 'Ludhiana']); // on the city is in the city
assert.deepEqual(at(3010), ['Madurai', 'Kanyakumari']);
assert.deepEqual(at(3011), ['Kanyakumari', null]);
assert.deepEqual(at(99999), ['Kanyakumari', null]);
const half = whereAt(75, STOPS); // halfway to Jammu
assert.ok(Math.abs(half.lat - (STOPS[0].lat + STOPS[1].lat) / 2) < 1e-9 && Math.abs(half.lon - (STOPS[0].lon + STOPS[1].lon) / 2) < 1e-9);

// A square run, a long ride, and a treadmill that never moved: two shapes.
const square = [[18.5, 73.8], [18.51, 73.8], [18.51, 73.81], [18.5, 73.81], [18.5, 73.8]];
const wall = wallOf([{ type: 'Run', pts: square }, { type: 'Ride', pts: Array.from({ length: 1000 }, (_, i) => [18 + i / 1000, 73]) }, { type: 'Run', pts: [[18.5, 73.8], [18.5, 73.8]] }, { type: 'Run', pts: [] }]);
assert.equal(wall.shapes.length, 2);
assert.notEqual(wall.shapes[0].color, wall.shapes[1].color);
assert.ok(wall.shapes[1].p.length <= 92); // thinned out
for (const s of wall.shapes) for (const [x, y] of s.p) assert.ok(x >= -1e-9 && x <= 1 + 1e-9 && y >= -1e-9 && y <= 1 + 1e-9);
for (const n of [1, 2, 7, 40, 365]) {
  const w = wallOf(Array.from({ length: n }, () => ({ type: 'Run', pts: square })));
  assert.equal(w.shapes.length, n);
  for (const s of w.shapes) assert.ok(s.x >= 0 && s.x + w.cell <= WALL[0] + 1e-6 && s.y >= 200 && s.y + w.cell <= WALL[1] - 100, `${n} routes fit`);
}

// North is up, and the count grows to every route by the end.
assert.ok(wallOf([{ type: 'Run', pts: [[18, 73], [19, 73]] }]).shapes[0].p[1][1] < 0.01);
const said = [];
const ctx = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 10 }) : k === 'fillText' ? (t) => said.push(t) : k === 'lineWidth' ? 4 : () => {}), set: () => true });
for (const k of [0, 0.5, 1]) { paintWall(ctx, wall, k); }
assert.deepEqual(said.filter((t) => /^\d+$/.test(t)), ['0', '1', '2']);
// The dog: runs and walks only, by India days, never from the future.
const now = Date.parse('2026-12-21T06:00:00Z'), act = (at, km, type = 'Run') => ({ sport_type: type, started_at: at, distance_m: km * 1000 });
const mood = (...a) => dogOf(a, now).mood;
assert.equal(mood(), 'asleep');
assert.equal(mood(act('2026-12-20T18:31:00Z', 5)), 'running'); // 00:01 today in India
assert.equal(mood(act('2026-12-20T18:29:00Z', 5)), 'ready');
assert.equal(mood(act('2026-12-18T01:00:00Z', 5, 'Walk')), 'waiting');
assert.equal(mood(act('2026-12-14T01:00:00Z', 5)), 'asleep');
assert.equal(mood(act('2026-12-21T01:00:00Z', 40, 'Ride')), 'asleep');
const d = dogOf([act('2026-12-20T01:00:00Z', 500), act('2025-12-30T01:00:00Z', 900)], now);
assert.deepEqual([d.km, d.collar[1], d.next[1]], [500, 'green', 'gold']);
console.log('pass  routes: where a distance gets you, and every route in its own cell');
