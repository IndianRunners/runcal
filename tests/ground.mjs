import assert from 'node:assert/strict';
import { squaresOf, groundOf, numberOf } from '../lib/ground.js';

const now = Date.UTC(2026, 11, 22), ago = (d) => new Date(now - d * 864e5).toISOString(), D = 360 / 2 ** 16; // one square of longitude
const lon = (k) => 73.8 - ((73.8 + 180) % D) + D * (k + 0.5);
// Two far-apart points still cover the squares between them; a jump of a hundred does not.
assert.equal(squaresOf([[18.5, lon(0)], [18.5, lon(4)]]).size, 5);
assert.equal(squaresOf([[18.5, lon(0)], [18.5, lon(100)]]).size, 1 + 1);
assert.equal(squaresOf([]).size, 0);
const lat = (k) => 18.5 - k * D * Math.cos(18.5 * Math.PI / 180);
const row = (k, from, to) => [[lat(k), lon(from)], [lat(k), lon(to)]];
const run = (pts, d, type = 'Run') => ({ type, pts, started_at: ago(d) });
const g = groundOf([run(row(0, 0, 3), 100), run(row(1, 0, 3), 90), run(row(1, 0, 3), 5), run(row(2, 0, 1), 5), run(row(9, 0, 3), 1, 'Ride'), run(row(9, 0, 3), 1, 'VirtualRun'), run([[28.6, 77.2]], 200)], now);
assert.deepEqual([g.total, g.fresh, g.block, g.away, g.w, g.h], [11, 2, 2, 1, 4, 3]); // a second visit does not make a square new
assert.equal(g.cells.filter((c) => c[3]).length, 4);
assert.equal(groundOf([]), null);
assert.equal(groundOf([run([[18.5, 73.8]], 1, 'Swim')]), null);

const day = (d, km, type = 'Run') => ({ sport_type: type, started_at: ago(d), distance_m: km * 1000 });
assert.deepEqual(numberOf([]), { n: 0, need: 1 });
assert.deepEqual(numberOf([day(1, 5), day(2, 5), day(3, 3.2), day(4, 40, 'Ride')]), { n: 3, need: 2 });
assert.deepEqual(numberOf([day(1, 1), day(1, 1), day(2, 2)]), { n: 2, need: 3 }); // two runs, one day
console.log('pass  ground: squares covered and the running number');
