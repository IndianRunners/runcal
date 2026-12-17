// The runner's own week, laid out one day at a time.
//
// Nothing here invents a number. The week's kilometres and its long run come
// from the plan the account page already builds out of the runner's last four
// weeks (lib/plan.js); the minutes come from the pace of the runner's own
// recent runs; the days come from the days the runner actually runs on. When a
// day is missed the rest of the week is rebuilt from what is left, and what
// does not fit is dropped rather than crammed into one run.
import { RUN_TYPES } from './plan.js';

const DAY = 86400000;
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAY_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const REST = 'rest', EASY = 'easy', LONG = 'long', RACE = 'race';

// 1 = Monday ... 7 = Sunday, on the India clock the rest of the site runs on.
export const dow = (t = Date.now()) => ((new Date(t + 330 * 60000).getUTCDay() + 6) % 7) + 1;

// A saved list of days, whatever shape it came back in.
export const cleanDays = (v) => (Array.isArray(v)
  ? [...new Set(v.map(Number).filter((n) => Number.isInteger(n) && n >= 1 && n <= 7))].sort((a, b) => a - b)
  : []);

// Tenths of a kilometre: the grid every runner's watch already shows, so a
// half marathon on the plan reads 21.1 km and not 21.
const tenth = (km) => Math.round(Number(km) * 10);
const back = (u) => u / 10;

// The week, day by day. The long run sits on the runner's long day; the rest of
// the week's kilometres are spread over the other days they run, the day before
// the long run shorter than the others. No easy day is longer than the long
// run, and anything that will not fit comes back as unplaced instead of being
// pushed into a day.
export function layout({ km, long, runDays, longDay }) {
  const days = cleanDays(runDays);
  const out = DAY_NAMES.map((name, i) => ({ d: i + 1, name, full: DAY_FULL[i], kind: REST, km: 0 }));
  const weekU = Math.max(0, tenth(km));
  if (!days.length) return { days: out, weekKm: back(weekU), longKm: 0, unplacedKm: back(weekU), runDays: [] };

  const longD = days.includes(Number(longDay)) ? Number(longDay) : days[days.length - 1];
  const longU = Math.min(weekU, Math.max(0, tenth(long)));
  const easy = days.filter((d) => d !== longD);
  // Tenths, as whole numbers: the day before the long run carries six of them.
  const weight = (d) => (d === longD - 1 ? 6 : 10);
  const sumW = easy.reduce((s, d) => s + weight(d), 0);
  const restU = weekU - longU;

  const share = new Map(easy.map((d) => [d, sumW ? Math.min(longU, Math.floor((restU * weight(d)) / sumW)) : 0]));
  let placed = [...share.values()].reduce((a, b) => a + b, 0);
  // Rounding, and the room left under the long run, go out a tenth of a
  // kilometre at a time, to the fullest days first.
  while (restU - placed > 0) {
    let gave = false;
    for (const d of [...easy].sort((a, b) => weight(b) - weight(a) || a - b)) {
      if (restU - placed <= 0) break;
      if (share.get(d) + 1 <= longU) { share.set(d, share.get(d) + 1); placed += 1; gave = true; }
    }
    if (!gave) break;
  }

  for (const day of out) {
    if (day.d === longD) { day.kind = LONG; day.km = back(longU); }
    else if (share.has(day.d)) { day.kind = EASY; day.km = back(share.get(day.d)); }
  }
  return {
    days: out,
    weekKm: back(weekU),
    longKm: back(longU),
    unplacedKm: back(Math.max(0, weekU - longU - placed)),
    runDays: days,
  };
}

// A missed day is rebuilt, not mourned. The long run moves to the next day the
// runner can still run; the missed easy kilometres go onto the days that are
// left, a quarter more each at most and never above the long run; whatever is
// still left is dropped, and the page says so. A race is never moved.
export function replan(week, { today, done = [], movableLong = true } = {}) {
  const days = week.days.map((x) => ({ ...x, was: x.km }));
  const doneSet = new Set(done.map(Number));
  const t = Number(today) || 1;
  const capU = tenth(week.longKm) > 0 ? tenth(week.longKm) : Infinity;
  const skipped = [];
  let poolU = 0, droppedU = 0;

  for (const day of days) {
    if (day.d >= t || doneSet.has(day.d)) continue;
    if (day.kind !== EASY && day.kind !== LONG) continue;
    if (day.kind === LONG && movableLong) {
      const next = days.find((x) => x.d > day.d && x.kind === EASY && !doneSet.has(x.d));
      if (next) {
        droppedU += tenth(next.km); // the easy run it stands in for is dropped
        next.kind = LONG;
        next.km = day.km;
        next.moved = true;
        day.kind = REST;
        day.km = 0;
        day.skipped = LONG;
        skipped.push({ d: day.d, kind: LONG, km: day.was, to: next.d });
        continue;
      }
    }
    if (day.kind === LONG) droppedU += tenth(day.km);
    else poolU += tenth(day.km);
    day.skipped = day.kind;
    day.kind = REST;
    day.km = 0;
    skipped.push({ d: day.d, kind: day.skipped, km: day.was });
  }

  // What is left goes onto the days still ahead, spread evenly a tenth of a
  // kilometre at a time, a quarter more than planned at most.
  const ahead = days.filter((x) => x.d >= t && (x.kind === EASY || x.kind === LONG));
  while (poolU > 0) {
    let gave = false;
    for (const x of ahead) {
      if (poolU <= 0) break;
      const ceiling = Math.min(capU, tenth(x.was) + Math.floor(tenth(x.was) * 0.25));
      if (tenth(x.km) + 1 <= ceiling) { x.km = back(tenth(x.km) + 1); poolU -= 1; gave = true; }
    }
    if (!gave) break;
  }
  droppedU += poolU;

  const plannedKm = days.reduce((s, x) => s + x.km, 0);
  return {
    days,
    skipped,
    droppedKm: back(droppedU),
    plannedKm: Math.round(plannedKm * 10) / 10,
    weekKm: week.weekKm,
    longKm: week.longKm,
  };
}

// Minutes for a distance, from the runner's own pace. No pace, no minutes.
export const minutesFor = (km, paceS) => (paceS > 0 ? Math.round((km * paceS) / 60) : null);

// The pace of the runner's own recent runs: the middle one, so a single fast
// run or a watch glitch does not set the week. Null under three runs.
export function recentPace(acts, now = Date.now(), days = 42) {
  const paces = acts
    .filter((a) => RUN_TYPES.includes(a.sport_type) && Date.parse(a.started_at) >= now - days * DAY
      && Number(a.distance_m) >= 3000 && Number(a.moving_time_s) > 0)
    .map((a) => Number(a.moving_time_s) / (Number(a.distance_m) / 1000))
    // Faster than 2:30 /km is a GPS glitch, not a run.
    .filter((p) => p >= 150 && p <= 600)
    .sort((a, b) => a - b);
  if (paces.length < 3) return null;
  return Math.round(paces[Math.floor(paces.length / 2)]);
}

// How long the runner's own sessions usually last, in minutes.
export function typicalSession(acts, now = Date.now(), days = 42) {
  const mins = acts
    .filter((a) => RUN_TYPES.includes(a.sport_type) && Date.parse(a.started_at) >= now - days * DAY
      && Number(a.moving_time_s) >= 600)
    .map((a) => Number(a.moving_time_s) / 60)
    .sort((a, b) => a - b);
  if (!mins.length) return null;
  return Math.round(mins[Math.floor(mins.length / 2)]);
}

// The days the runner actually runs on: a weekday they ran on in at least two
// of the last four weeks. Their own pattern is a better start than a question.
export function inferDays(acts, now = Date.now()) {
  const counts = new Map();
  for (const a of acts) {
    if (!RUN_TYPES.includes(a.sport_type)) continue;
    const t = Date.parse(a.started_at);
    if (!(t >= now - 28 * DAY && t < now)) continue;
    const d = dow(t);
    counts.set(d, (counts.get(d) || 0) + 1);
  }
  const twice = [...counts.entries()].filter(([, n]) => n >= 2).map(([d]) => d).sort((a, b) => a - b);
  if (twice.length) return twice;
  return [...counts.keys()].sort((a, b) => a - b);
}

// The weekday of the longest recent run: where the long run already sits.
export function inferLongDay(acts, now = Date.now()) {
  let best = null;
  for (const a of acts) {
    if (!RUN_TYPES.includes(a.sport_type)) continue;
    const t = Date.parse(a.started_at);
    if (!(t >= now - 42 * DAY && t < now)) continue;
    const km = Number(a.distance_m || 0);
    if (!(km > 0)) continue;
    if (!best || km > best.km) best = { km, d: dow(t) };
  }
  return best ? best.d : null;
}

// Two strength days, on days off, as far from the long run as the week allows.
export function strengthDays(runDays, longDay) {
  const days = cleanDays(runDays);
  const longD = Number(longDay);
  const rest = [1, 2, 3, 4, 5, 6, 7].filter((d) => !days.includes(d) && d !== longD);
  const away = (d) => { const raw = Math.abs(d - longD); return Math.min(raw, 7 - raw); };
  if (!rest.length) {
    // Seven days of running: the two shortest days take the strength work.
    return days.filter((d) => d !== longD).slice(0, 2).sort((a, b) => a - b);
  }
  return rest.sort((a, b) => away(b) - away(a) || a - b).slice(0, 2).sort((a, b) => a - b);
}
