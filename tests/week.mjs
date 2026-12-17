// The training week's arithmetic. No database needed: node tests/week.mjs
import assert from 'node:assert/strict';
import { dow, cleanDays, layout, replan, minutesFor, recentPace, typicalSession, inferDays, inferLongDay, strengthDays, EASY, LONG, REST } from '../lib/week.js';

const D = 86400000;
// 2026-12-17 is a Thursday, and the site counts days on the India clock.
const now = Date.parse('2026-12-17T12:00:00+05:30');
assert.equal(dow(now), 4);
assert.equal(dow(Date.parse('2026-12-14T00:30:00+05:30')), 1, 'Monday');
assert.equal(dow(Date.parse('2026-12-20T23:30:00+05:30')), 7, 'Sunday late');
assert.equal(dow(Date.parse('2026-12-21T00:30:00+05:30')), 1, 'Monday, a minute later');

assert.deepEqual(cleanDays([3, 1, 3, 9, 'x', 7]), [1, 3, 7]);
assert.deepEqual(cleanDays(undefined), []);

// A 40 km week with a 14 km long run on the Saturday, running Mon, Wed, Fri, Sat.
const w = layout({ km: 40, long: 14, runDays: [1, 3, 5, 6], longDay: 6 });
assert.equal(w.days.length, 7);
assert.equal(w.weekKm, 40);
assert.equal(w.longKm, 14);
assert.equal(w.unplacedKm, 0);
const at = (d) => w.days[d - 1];
assert.equal(at(6).kind, LONG);
assert.equal(at(6).km, 14);
assert.deepEqual([at(1).km, at(3).km, at(5).km], [10, 10, 6]);
assert.ok(at(5).km < at(3).km, 'the day before the long run is the shortest');
assert.equal(at(2).kind, REST);
assert.equal(w.days.reduce((s, x) => s + x.km, 0), 40, 'the days add up to the week');
assert.ok(w.days.every((x) => x.kind === REST || x.km <= 14), 'no day is longer than the long run');

// A long run too short to hold the week: what will not fit is returned, not crammed.
const capped = layout({ km: 40, long: 8, runDays: [1, 3, 5, 6], longDay: 6 });
assert.ok(capped.days.every((x) => x.km <= 8));
assert.ok(capped.unplacedKm > 0, 'a 40 km week will not fit on four days with an 8 km long run');
assert.equal(Math.round(capped.days.reduce((s, x) => s + x.km, 0) + capped.unplacedKm), 40);

// Two days: the long run and one more, with the rest left over.
const two = layout({ km: 40, long: 14, runDays: [3, 6], longDay: 6 });
assert.equal(two.days[2].km, 14);
assert.equal(two.days[5].km, 14);
assert.equal(two.unplacedKm, 12);

// One day: only the long run, everything else unplaced.
const one = layout({ km: 40, long: 14, runDays: [6], longDay: 6 });
assert.equal(one.days[5].km, 14);
assert.equal(one.unplacedKm, 26);

// No days: no plan, all of it unplaced.
const none = layout({ km: 40, long: 14, runDays: [], longDay: 6 });
assert.equal(none.unplacedKm, 40);
assert.ok(none.days.every((x) => x.kind === REST));

// A long day that is not a running day falls back to the last day they run.
const fallback = layout({ km: 30, long: 10, runDays: [2, 4], longDay: 6 });
assert.equal(fallback.days[3].kind, LONG);
assert.equal(fallback.days[3].km, 10);

// A skipped easy day: a quarter more on what is left at most, the rest dropped.
const r1 = replan(w, { today: 5, done: [1] });
assert.equal(r1.days[2].kind, REST, 'Wednesday is gone');
assert.equal(r1.days[2].skipped, EASY);
assert.equal(r1.days[4].km, 7.5, 'Friday takes 1.5 km more, a quarter of its 6');
assert.equal(r1.days[5].km, 14, 'the long run is not made longer');
assert.equal(r1.droppedKm, 8.5);
assert.equal(r1.plannedKm, 31.5);
assert.deepEqual(r1.skipped.map((s) => [s.d, s.kind, s.km]), [[3, EASY, 10]]);

// A day that has a run logged is not skipped, and today is never skipped.
const r2 = replan(w, { today: 5, done: [1, 3] });
assert.equal(r2.skipped.length, 0);
assert.equal(r2.plannedKm, 40);
const r3 = replan(w, { today: 3, done: [1] });
assert.equal(r3.skipped.length, 0, 'today is not over yet');

// A skipped long run moves to the next day they can run; that easy run is dropped.
const longWed = layout({ km: 40, long: 14, runDays: [1, 3, 5], longDay: 3 });
const r4 = replan(longWed, { today: 4, done: [1] });
assert.equal(r4.days[2].kind, REST);
assert.equal(r4.days[4].kind, LONG, 'the long run moves to Friday');
assert.equal(r4.days[4].km, 14);
assert.equal(r4.days[4].moved, true);
assert.deepEqual(r4.skipped, [{ d: 3, kind: LONG, km: 14, to: 5 }]);
assert.equal(r4.plannedKm, 40 - r4.droppedKm);

// Race week: a missed easy day is absorbed, and the race never moves or grows.
const raceWeek = layout({ km: 21.1, long: 21.1, runDays: [1, 3, 6], longDay: 6 });
const r5 = replan(raceWeek, { today: 5, done: [1], movableLong: false });
assert.equal(r5.days[2].skipped, EASY);
assert.equal(r5.days[5].km, 21.1, 'the race is still there, and no longer');
// A long run that cannot move is dropped rather than run late.
const stuck = replan(layout({ km: 40, long: 14, runDays: [1, 3, 5], longDay: 3 }), { today: 4, done: [1], movableLong: false });
assert.ok(!stuck.skipped.find((s) => s.kind === LONG)?.to, 'nothing moves in race week');
assert.equal(stuck.days[2].skipped, LONG);

// Nothing skipped: the week is untouched.
const r6 = replan(w, { today: 1, done: [] });
assert.deepEqual(r6.days.map((x) => x.km), w.days.map((x) => x.km));
assert.equal(r6.droppedKm, 0);

// Minutes come from the runner's own pace, and are absent without one.
assert.equal(minutesFor(10, 300), 50);
assert.equal(minutesFor(5.5, 330), 30);
assert.equal(minutesFor(10, null), null);

const run = (daysAgo, km, min) => ({ sport_type: 'Run', distance_m: km * 1000, moving_time_s: min * 60, started_at: new Date(now - daysAgo * D).toISOString() });
const acts = [run(3, 8, 44), run(5, 10, 60), run(7, 6, 35), run(9, 12, 70), { sport_type: 'Ride', distance_m: 40000, moving_time_s: 5400, started_at: new Date(now - 4 * D).toISOString() }];
// Paces: 5:30, 6:00, 5:50, 5:50 -> middle 5:50 = 350 s.
assert.equal(recentPace(acts, now), 350);
assert.equal(recentPace(acts.slice(0, 2), now), null, 'under three runs, no pace');
assert.equal(typicalSession(acts, now), 60, 'the middle of 35, 44, 60, 70');
assert.equal(typicalSession([], now), null);

// The days they already run: a weekday in at least two of the last four weeks.
const pattern = [
  run(2, 8, 45), run(9, 8, 45), run(16, 8, 45), // a Tuesday, twice over (2026-12-15 is a Tuesday)
  run(4, 6, 35), run(11, 6, 35),                 // a Sunday
  run(1, 5, 30),                                 // a Wednesday, once
];
const days = inferDays(pattern, now);
assert.deepEqual(days, [2, 7]);
assert.equal(inferLongDay(pattern, now), 2, 'the longest recent run is the Tuesday one');
assert.deepEqual(inferDays([], now), []);
assert.equal(inferLongDay([], now), null);

// Two strength days, on days off, as far from the long run as the week allows.
assert.deepEqual(strengthDays([1, 3, 5, 6], 6), [2, 4]);
assert.deepEqual(strengthDays([1, 2, 3, 4, 5, 6, 7], 6), [1, 2], 'seven days of running: the shortest days take it');

console.log('week: all passed');
