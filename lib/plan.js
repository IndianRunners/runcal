// Plain arithmetic for the account page: no network, no guesses about races.
import { startOfIST } from './dates.js';
const IST = 330 * 60000, DAY = 86400000;
// What counts as a run, everywhere on the site.
export const RUN_TYPES = ['Run', 'VirtualRun', 'TrailRun'];
const dayOf = (t) => Math.floor((t + IST) / DAY);

// Days in a row with an activity, ending today. A quiet today is not a break
// yet: it counts back from yesterday instead.
export function dayStreak(times, now = Date.now()) {
  const have = new Set(times.map(dayOf));
  let d = dayOf(now);
  if (!have.has(d)) d -= 1;
  let n = 0;
  while (have.has(d)) { n += 1; d -= 1; }
  return n;
}

// Weeks in a row with an activity, counting back from this one (weeks start
// Monday in India). A quiet week so far is not a break yet.
export function weekStreak(times, now = Date.now()) {
  const week = (t) => Math.floor((t + IST + 3 * DAY) / (7 * DAY));
  const have = new Set(times.map(week));
  let w = week(now);
  if (!have.has(w)) w -= 1;
  let n = 0;
  while (have.has(w)) { n += 1; w -= 1; }
  return n;
}

// The race a goal's plan aims at: the first of his races (going first, then
// followed, each by date) that has the goal's distance.
export const raceFor = (goal, ahead) => (goal && ahead?.find((r) => r.buckets?.includes(goal.bucket))) || null;

// A simple build to race day, rebuilt each week from the runner's last four
// weeks: at most 10% more each week, every fourth week lighter, then a taper.
// weeks counts this week as 1 and race week as the last. Whole km.
const PEAK = { 5: 30, 10: 40, 21: 50, 42: 65 };
const LONG = { 5: 8, 10: 14, 21: 20, 42: 32 };
export function plan(raceKm, weeks, baseKm) {
  const key = raceKm < 6 ? 5 : raceKm < 11 ? 10 : raceKm < 22 ? 21 : 42;
  const taper = key === 42 ? 3 : 2;
  const peak = Math.max(PEAK[key], baseKm);
  const out = [];
  let km = Math.max(10, baseKm);
  for (let i = 0; i < weeks; i++) {
    const left = weeks - i;
    let w, phase;
    if (left === 1) { w = Math.max(raceKm, peak * 0.4); phase = 'race'; }
    else if (left <= taper) { w = peak * (left === 2 ? 0.6 : 0.75); phase = 'taper'; }
    else if ((i + 1) % 4 === 0) { w = km * 0.8; phase = 'lighter'; }
    else { w = km; phase = 'build'; km = Math.min(peak, km * 1.1); }
    const long = left === 1 ? raceKm : Math.max(3, Math.min(LONG[key], w * 0.35));
    out.push({ km: Math.round(w), long: Math.round(long * 10) / 10, phase });
  }
  return out;
}

// Weeks from this one to race week, counting both: race this week is 1.
export const weeksTo = (date, now = Date.now()) =>
  Math.floor((startOfIST('week', Date.parse(`${date}T06:00:00+05:30`)) - startOfIST('week', now)) / (7 * DAY)) + 1;

// The run km a plan asks of this week, or null without a race and a goal.
export function weekPlan(acts, goal, race, now = Date.now()) {
  if (!goal || !race) return null;
  const weeks = weeksTo(race.date, now);
  if (weeks < 1) return null;
  const wk = startOfIST('week', now);
  const base = acts.filter((a) => RUN_TYPES.includes(a.sport_type) && Date.parse(a.started_at) >= wk - 28 * DAY && Date.parse(a.started_at) < wk)
    .reduce((s, a) => s + Number(a.distance_m || 0), 0) / 4000;
  // shortcut: plans longer than 24 weeks start their curve 24 weeks out; fine for how far ahead races are listed.
  const p = plan(goal.km, Math.min(weeks, 24), base);
  return { goal, weeks, rows: p, base, starts: weeks > 24 ? weeks - 24 : 0 };
}

