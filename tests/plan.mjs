// The account page's arithmetic. No database needed: node tests/plan.mjs
import assert from 'node:assert/strict';
import { dayStreak, weekStreak, raceFor, plan, weeksTo, weekPlan } from '../lib/plan.js';

const D = 86400000, now = Date.parse('2026-12-16T12:00:00+05:30');
assert.equal(dayStreak([], now), 0);
assert.equal(dayStreak([now - 2 * D, now - D, now], now), 3);
assert.equal(dayStreak([now - 2 * D, now - D], now), 2, 'a quiet today is not a break');
assert.equal(dayStreak([now - 3 * D, now - D], now), 1);
// 23:30 and 00:30 IST are two days, though the same UTC day.
assert.equal(dayStreak([Date.parse('2026-12-15T23:30:00+05:30'), Date.parse('2026-12-16T00:30:00+05:30')], now), 2);

const p = plan(21.0975, 12, 20);
assert.equal(p.length, 12);
assert.deepEqual(p.map((w) => w.phase), ['build', 'build', 'build', 'lighter', 'build', 'build', 'build', 'lighter', 'build', 'build', 'taper', 'race']);
for (let i = 1; i < 9; i++) if (p[i].phase === 'build' && p[i - 1].phase === 'build') assert.ok(p[i].km <= Math.ceil(p[i - 1].km * 1.1), 'never more than 10% up');
assert.ok(Math.max(...p.map((w) => w.km)) <= 50);
assert.ok(p.every((w) => w.long <= 21.1));
assert.equal(p[11].long, 21.1, 'race week long run is the race');
assert.equal(plan(42.195, 5, 30).filter((w) => w.phase === 'taper').length, 2, 'marathon taper is 3 weeks with race week');
assert.equal(plan(5, 1, 10)[0].phase, 'race');
assert.ok(plan(10, 8, 60).every((w) => w.km <= 60), 'a big base is not pushed past itself');
// 2026-12-16 is a Wednesday. Sunday the 20th is still this week; Monday the 21st is next.
assert.equal(weeksTo('2026-12-20', now), 1);
assert.equal(weeksTo('2026-12-21', now), 2);
assert.equal(weekPlan([], { km: 10 }, null, now), null);
assert.equal(weekPlan([], { km: 10 }, { date: '2026-12-01' }, now), null, 'a race gone by has no plan');
const runs = [1, 2, 3, 4].map((w) => ({ sport_type: 'Run', distance_m: 20000, started_at: new Date(now - w * 7 * D).toISOString() }));
const wp = weekPlan(runs, { km: 21.0975 }, { date: '2027-03-07' }, now);
assert.equal(wp.base, 20);
assert.equal(wp.rows.length, 12);
assert.equal(weekPlan(runs, { km: 42.195 }, { date: '2027-12-05' }, now).starts, 27);
// Weeks start Monday 00:00 in India: Sunday 23:30 and Monday 00:30 are two weeks.
const sun = Date.parse('2026-12-13T23:30:00+05:30'), mon = Date.parse('2026-12-14T00:30:00+05:30');
assert.equal(weekStreak([sun, mon], now), 2);
assert.equal(weekStreak([sun], now), 1, 'a quiet week so far is not a break');
assert.equal(weekStreak([sun - 7 * D], now), 0);
assert.equal(weekStreak([], now), 0);

const tenK = { slug: 'a', buckets: ['10k', '5k'] }, half = { slug: 'b', buckets: ['half-marathon'] };
assert.equal(raceFor({ bucket: 'marathon' }, [tenK, half]), null, 'no plan for a race of another distance');
assert.equal(raceFor({ bucket: 'half-marathon' }, [tenK, half]), half);
assert.equal(raceFor(undefined, [tenK]), null);
console.log('plan: all passed');
