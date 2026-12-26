import assert from 'node:assert/strict';
import { predict, marks, phaseAt, morning } from '../lib/tools.js';

assert.equal(predict(3000, 10, 10), 3000);
assert.equal(Math.round(predict(3000, 10, 21.0975)), 6619); // 50:00 for 10K is about 1:50:19 for a half
const m = marks(14400, 42.195);
assert.deepEqual([m.length, m[0].km, m.at(-1).s], [9, 5, 14400]);
assert.equal(marks(1500, 5).length, 5); // 1, 2, 3, 4 and the finish, never 5 km twice
const plan = { run: 60, walk: 30, rounds: 2 }; // run 60, walk 30, run 60
assert.deepEqual([0, 59, 60, 89, 90, 149, 150].map((t) => phaseAt(t, plan).kind), ['run', 'run', 'walk', 'walk', 'run', 'run', 'done']);
assert.deepEqual([phaseAt(60, plan).left, phaseAt(90, plan).round], [30, 2]);
assert.equal(phaseAt(60, { run: 60, walk: 0, rounds: 2 }).round, 2);
const day = morning('05:30', { early: 45, travel: 30, ready: 30, food: 150 });
assert.deepEqual(day.map((x) => x.clock), ['03:00', '03:00', '04:15', '04:45', '05:30']);
const night = morning('00:30', { early: 45, travel: 30, ready: 30, food: 60 });
assert.deepEqual([night[0].clock, night[0].dayBefore, night.at(-1).dayBefore], ['22:45', true, false]);
console.log('tools: all passed');
