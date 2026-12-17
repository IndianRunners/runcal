import assert from 'node:assert/strict';
import { birthdayGoal, nextBirthday } from '../lib/birthday.js';

const run = (iso, km) => ({ started_at: iso, sport_type: 'Run', distance_m: km * 1000 });
const at = (iso) => Date.parse(iso);
// Born 14 Jan 1995. 17 Dec 2026 is outside the window.
assert.equal(birthdayGoal('1995-01-14', 'age', [], at('2026-12-17T04:30:00Z')), null);
// 4 Jan 2027: ten days to go, turning 32.
let g = birthdayGoal('1995-01-14', 'age', [], at('2027-01-04T04:30:00Z'));
assert.deepEqual([g.toGo, g.age, g.target, g.what], [10, 32, 32, '32 km for 32']);
// On the day: 05:30 IST run of 20 km counts; the day before does not.
g = birthdayGoal('1995-01-14', 'age', [run('2027-01-14T00:00:00Z', 20), run('2027-01-13T10:00:00Z', 9)], at('2027-01-14T06:00:00Z'));
assert.deepEqual([g.isDay, g.done], [true, 20]);
g = birthdayGoal('1995-01-14', 'date', [run('2027-01-14T00:00:00Z', 14.2)], at('2027-01-20T06:00:00Z'));
assert.deepEqual([g.toGo < 0, g.target, Math.round(g.done * 10), g.what], [true, 14, 142, '14 km for the 14th']);
// Month goal counts the whole birthday month.
g = birthdayGoal('1995-01-14', 'month', [run('2027-01-02T01:00:00Z', 10), run('2026-12-31T01:00:00Z', 50)], at('2027-01-05T06:00:00Z'));
assert.deepEqual([g.target, g.done, g.what], [32, 10, '32 km in January']);
// Streak: 5 Jan with 1–4 Jan done, today not yet, is still alive; a gap ends it.
const days = (n) => Array.from({ length: n }, (_, i) => run(`2027-01-0${i + 1}T01:00:00Z`, 3));
g = birthdayGoal('1995-01-14', 'streak', days(4), at('2027-01-05T06:00:00Z'));
assert.deepEqual([g.target, g.done, g.alive], [31, 4, true]);
g = birthdayGoal('1995-01-14', 'streak', days(4).filter((_, i) => i !== 1), at('2027-01-05T06:00:00Z'));
assert.equal(g.alive, false);
// 29 Feb in a non-leap year: the 28th is the day.
g = birthdayGoal('2000-02-29', 'age', [run('2027-02-28T01:00:00Z', 27)], at('2027-02-28T06:00:00Z'));
assert.deepEqual([g.isDay, g.done, g.age], [true, 27, 27]);
assert.equal(birthdayGoal(null, 'age', [], Date.now()), null);
// The account card's countdown, any time of year.
assert.deepEqual(nextBirthday('1995-01-14', at('2026-12-17T04:30:00Z')), { days: 28, turns: 32 });
assert.deepEqual(nextBirthday('1995-12-17', at('2026-12-17T04:30:00Z')), { days: 0, turns: 31 }); // on the day
assert.deepEqual(nextBirthday('1995-12-17', at('2026-12-17T20:00:00Z')), { days: 364, turns: 32 }); // 01:30 IST on the 18th: next year
console.log('birthday: all passed');
