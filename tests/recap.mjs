import assert from 'node:assert/strict';
import { recap, recapText, bounds, receipt } from '../lib/recap.js';

// Wed 17 Dec 2026, 10:00 IST.
const now = Date.parse('2026-12-17T04:30:00Z');
const a = (iso, sport_type, km, min) => ({ started_at: iso, sport_type, distance_m: km * 1000, moving_time_s: min * 60 });
const acts = [
  a('2026-12-14T00:30:00Z', 'Run', 5, 30),      // Mon 06:00 IST
  a('2026-12-15T00:30:00Z', 'Run', 12.4, 70),   // Tue
  a('2026-12-16T01:00:00Z', 'Ride', 30, 60),    // Wed
  a('2026-12-13T18:00:00Z', 'Run', 8, 45),      // Sun 23:30 IST: last week
  a('2026-12-13T19:00:00Z', 'Run', 3, 20),      // Mon 00:30 IST: this week
  a('2026-12-15T02:00:00Z', 'Yoga', 0, 30),     // other, by time
  a('2026-12-16T13:00:00Z', 'WeightTraining', 0, 45), // Wed 18:30 IST
];

const w = recap(acts, 'week', false, now);
assert.equal(w.count, 6);
assert.equal(w.by.strength.n, 1);
assert.equal(w.by.other.h, 0.5);
assert.equal(w.by.run.n, 3);
assert.equal(Math.round(w.by.run.km * 10), 204);
assert.equal(w.by.ride.km, 30);
assert.equal(w.longest, 12.4);
assert.equal(w.active, 3);
assert.equal(w.best, 3);
assert.equal(w.bars.length, 7);
assert.equal(w.bars[0], 50);  // Mon: 30 + 20 minutes
assert.equal(w.bars[2], 105); // Wed: 60 ride + 45 strength
assert.equal(w.label, '14 Dec – 20 Dec 2026');

const lw = recap(acts, 'week', true, now);
assert.equal(lw.count, 1);
assert.equal(lw.bars[6], 45);  // Sunday

const m = recap(acts, 'month', false, now);
assert.equal(m.bars.length, 31);
assert.equal(m.label, 'December 2026');
const q = recap(acts, 'quarter', false, now);
assert.equal(q.bars.length, 14);  // Oct–Dec in weeks
assert.equal(q.label, 'Oct – Dec 2026');
assert.equal(recap(acts, 'quarter', true, now).label, 'Jul – Sep 2026');

const [f, t] = bounds('month', true, now);
assert.equal(new Date(f).toISOString(), '2026-10-31T18:30:00.000Z');
assert.equal(new Date(t).toISOString(), '2026-11-30T18:30:00.000Z');

const txt = recapText(w, 'Asha');
assert.match(txt, /^\*Asha’s week\* · 14 Dec – 20 Dec 2026\n🏃 20\.4 km · 3 runs\n🚴 30 km · 1 ride\n🏋️ 45 min · 1 strength session\n🤸 30 min · 1 other session\n⏱️ 4 h 15 min moving · longest run 12\.4 km\n🔥 3 days in a row\n✨ Early bird · 4 of 6 out before 7 am\n✨ 4 sports in one week\nRunCal · runcal\.link$/);
assert.match(recapText(w, '', 'markdown'), /^\*\*My week\*\*.*  \n/);
assert.doesNotMatch(recapText(recap([], 'week', false, now), ''), /⏱️|🔥/);

// Against their own history: twelve weeks of 10 km, then a 21 km week with a hike.
const hist = [];
for (let w = 1; w <= 14; w++) hist.push(a(new Date(Date.parse('2026-12-14T00:30:00Z') - w * 7 * 864e5).toISOString(), 'Run', 10, 60));
hist.push(a('2026-12-14T12:30:00Z', 'Run', 21, 130), a('2026-12-16T02:00:00Z', 'Hike', 9, 200));
hist[hist.length - 1].elevation_m = 744;
const h = recap(hist, 'week', false, now);
assert.deepEqual(h.said.slice(0, 2), ['Biggest week of the last 13', 'Already past last week’s 10 km']);
assert.ok(h.said.includes('Longest run in three months · 21 km'));
assert.ok(h.said.includes('744 m climbed on foot'));
assert.match(recapText(h, ''), /🥾 9 km · 1 hike · 744 m up/);
// A new user: nothing compared with a past they do not have here.
assert.deepEqual(recap(hist.slice(-2), 'week', false, now).said, ['744 m climbed on foot']);
// The year so far: 2026, a bar a week, and never "biggest year" without a year to compare.
const y = recap(acts, 'year', false, now);
assert.equal(y.label, '2026');
assert.equal(y.count, 7);
assert.equal(y.bars.length, 53);
assert.ok(!y.said.some((l) => /Biggest year/.test(l)), y.said.join(' | '));
// The receipt: a line for each activity in order while they fit, by sport after that.
const bill = receipt(w);
assert.deepEqual(bill.items.map((i) => i.join(' | ')), ['14 Dec  Run | 3 km', '14 Dec  Run | 5 km', '15 Dec  Run | 12.4 km', '15 Dec  Other session | 30 min', '16 Dec  Ride | 30 km', '16 Dec  Strength session | 45 min']);
assert.deepEqual(bill.total, [['Total', '50.4 km'], ['Moving', '4 h 15 min'], ['Longest run', '12.4 km'], ['Days out', '3']]);
const busy = receipt(recap([...acts, ...Array.from({ length: 9 }, () => a('2026-12-16T02:00:00Z', 'Run', 1, 6))], 'week', false, now));
assert.deepEqual(busy.items, [['12 × Runs', '29.4 km'], ['1 × Ride', '30 km'], ['1 × Strength session', '45 min'], ['1 × Other session', '30 min']]);
assert.deepEqual(receipt(recap([a('2026-12-15T02:00:00Z', 'Yoga', 0, 30)], 'week', false, now)).total, [['Moving', '30 min'], ['Days out', '1']]);
console.log('recap: all passed');
