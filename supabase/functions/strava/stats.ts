// The two stats that go in the activity block. One of each kind, and never
// anything that is not in the data.
//
// The distance stats cover the calendar month, so the words "this month" on the
// line are true.

import JOURNEY from './journey.json' with { type: 'json' };

const DAY_MS = 86400000;

// The first moment of the calendar month, in his days rather than UTC's: the
// month turns over at midnight IST, which is 18:30 UTC the day before.
export function startOfMonth(now = Date.now()): number {
  const d = new Date(now + 330 * 60000);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - 330 * 60000;
}
// Days are his days, not UTC's.
const dayKey = (ms: number) => Math.floor((ms + 330 * 60000) / DAY_MS);
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

// Consecutive days with at least one run. Today counts if he has run today;
// otherwise the streak ends at the most recent run day, and a full missed day
// breaks it.
export function daysUnbroken(dates: string[], now = Date.now()): number {
  const days = new Set(dates.map((d) => dayKey(Date.parse(d))).filter((n) => Number.isFinite(n)));
  if (!days.size) return 0;
  let cursor = dayKey(now);
  if (!days.has(cursor)) {
    const latest = Math.max(...days);
    if (latest < cursor - 1) return 0;
    cursor = latest;
  }
  let n = 0;
  while (days.has(cursor)) { n += 1; cursor -= 1; }
  return n;
}

// Weeks in a row with at least one run, counting back from this week. A week
// that has not started yet is not a broken streak, so an empty current week
// looks back one further before deciding.
export function unbrokenWeeks(dates: string[], now = Date.now()): number {
  // Weeks run Monday to Sunday in his days, like the day streak above.
  const weekOf = (ms: number) => Math.floor((ms + 330 * 60000 + 3 * DAY_MS) / (7 * DAY_MS));
  const weeks = new Set(dates.map((d) => weekOf(Date.parse(d))).filter((n) => Number.isFinite(n)));
  let w = weekOf(now);
  if (!weeks.has(w)) w -= 1;
  let n = 0;
  while (weeks.has(w)) { n += 1; w -= 1; }
  return n;
}

// Days first if there are enough of them, otherwise weeks, otherwise nothing.
// Never a streak of one, never zero, never "no streak".
export function streakStat(dates: string[], now = Date.now()): string | null {
  const d = daysUnbroken(dates, now);
  if (d >= 3) return `🔥 ${d}-day streak`;
  const w = unbrokenWeeks(dates, now);
  if (w >= 2) return `🔥 ${w}-week streak`;
  return null;
}

// Rides this month as one line: count, kilometres and the climbing together.
// "4 rides · 186 km · 1,240 m climbed this month"; climbing only when there was some.
export function rideMonthStat(rides: Array<{ distance_m: number; elevation_m?: number | null }>): string {
  const km = Math.round(rides.reduce((s, r) => s + Number(r.distance_m || 0), 0) / 1000);
  const up = Math.round(rides.reduce((s, r) => s + Number(r.elevation_m || 0), 0));
  return [plural(rides.length, 'ride', 'rides'), `${km.toLocaleString('en-IN')} km`, up >= 100 ? `${up.toLocaleString('en-IN')} m climbed` : null]
    .filter(Boolean).join(' · ') + ' this month';
}

// The ride streak, said the way riders count: days in a row, then weeks.
export function rideStreakStat(dates: string[], now = Date.now()): string | null {
  const d = daysUnbroken(dates, now);
  if (d >= 3) return `${d} days riding in a row`;
  const w = unbrokenWeeks(dates, now);
  if (w >= 2) return `${w} weeks of riding unbroken`;
  return null;
}

// "3rd walk this week · 14.2 km walked this month". The week runs Monday to
// Sunday in India time, like the streaks.
export function walkWeekStat(dates: string[], monthDistancesM: number[], now = Date.now(), noun = 'walk', done = 'walked'): string {
  const week = (ms: number) => Math.floor((ms + 330 * 60000 + 3 * DAY_MS) / (7 * DAY_MS));
  const n = dates.filter((d) => week(Date.parse(d)) === week(now)).length || 1;
  const nth = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  const km = monthDistancesM.reduce((s, m) => s + m, 0) / 1000;
  return `${n}${nth} ${noun} this week · ${km.toFixed(1)} km ${done} this month`;
}

// Days in a row with a walk, only once it is worth saying.
export function walkStreakStat(dates: string[], now = Date.now()): string | null {
  const d = daysUnbroken(dates, now);
  return d >= 3 ? `${d} days in a row` : null;
}

// A run counts in one bracket only: a 12K run is one 10K run, not a 10K and a
// 5K.
// This week's km, once there is more than this one run in it: "24.5 km this week".
export function weekKmStat(rows: Array<{ started_at: string; distance_m: number }>, now = Date.now()): string | null {
  const wk = rows.filter((a) => { const t = Date.parse(a.started_at); return t >= startOfWeek(now) && t <= now; });
  return wk.length >= 2 ? `${(wk.reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000).toFixed(1).replace(/\.0$/, '')} km this week` : null;
}

export function distanceStat(distancesM: number[]): string {
  const tens = distancesM.filter((m) => m >= 10000).length;
  if (tens >= 1) return `${plural(tens, 'run', 'runs')} of 10K this month`;
  const fives = distancesM.filter((m) => m >= 5000).length;
  if (fives >= 1) return `${plural(fives, 'run', 'runs')} of 5K this month`;
  return `${plural(distancesM.length, 'run', 'runs')} this month`;
}

// His goals for one sport. At most one is written into the block, the first
// he has set of: month, week, quarter, year distance, then times a week.
export type Goals = Partial<Record<'week_km' | 'month_km' | 'quarter_km' | 'year_km' | 'week_h' | 'week_count', number>>;
const IST = 330 * 60000;
export function startOfWeek(now = Date.now()): number {
  return Math.floor((now + IST + 3 * DAY_MS) / (7 * DAY_MS)) * 7 * DAY_MS - 3 * DAY_MS - IST;
}
export function startOfQuarter(now = Date.now()): number {
  const d = new Date(now + IST);
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - (d.getUTCMonth() % 3), 1) - IST;
}
export function startOfYear(now = Date.now()): number {
  return Date.UTC(new Date(now + IST).getUTCFullYear(), 0, 1) - IST;
}

// "112 of 150 km this month ▰▰▰▰▰▰▰▱▱▱", "163 km this month · goal reached ✓", "3 of 4 runs this week ▰▰▰▰▰▰▰▰▱▱".
const bar = (done: number, target: number) => { const n = Math.min(9, Math.floor((done / target) * 10)); return '▰'.repeat(n) + '▱'.repeat(10 - n); };
export function goalStat(rows: Array<{ started_at: string; distance_m: number; moving_time_s?: number | null }>, goal: Goals | undefined, noun: string, now = Date.now()): string | null {
  if (!goal) return null;
  const since = (t: number) => rows.filter((a) => Date.parse(a.started_at) >= t && Date.parse(a.started_at) <= now);
  const km = (t: number) => since(t).reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;
  const say = (done: number, target: number, unit: string, when: string) => {
    const d = unit === 'km' ? Math.round(done) : done;
    return d >= target ? `${d.toLocaleString('en-IN')} ${unit} ${when} · goal reached ✓` : `${d.toLocaleString('en-IN')}/${target.toLocaleString('en-IN')} ${unit} ${when} ${bar(d, target)}`;
  };
  if (goal.month_km) return say(km(startOfMonth(now)), goal.month_km, 'km', 'this month');
  if (goal.week_km) return say(km(startOfWeek(now)), goal.week_km, 'km', 'this week');
  if (goal.quarter_km) return say(km(startOfQuarter(now)), goal.quarter_km, 'km', 'this quarter');
  if (goal.year_km) return say(km(startOfYear(now)), goal.year_km, 'km', 'this year');
  if (goal.week_h) {
    const h = since(startOfWeek(now)).reduce((s, a) => s + Number(a.moving_time_s || 0), 0) / 3600;
    const d = Math.round(h * 10) / 10;
    return d >= goal.week_h ? `${d} h this week · goal reached ✓` : `${d}/${goal.week_h} h this week ${bar(d, goal.week_h)}`;
  }
  if (goal.week_count) return say(since(startOfWeek(now)).length, goal.week_count, `${noun}s`, 'this week');
  return null;
}

// The round total this run carried the year past, if any: "1,000 km of running in 2026".
// 100, 250, 500, 750, 1,000, then every 500.
export function milestoneStat(beforeM: number, afterM: number, year: number, doing = 'running'): string | null {
  const b = beforeM / 1000, a = afterM / 1000, marks = [100, 250, 500, 750];
  for (let k = 1000; k <= a; k += 500) marks.push(k);
  const hit = marks.filter((m) => b < m && a >= m).pop();
  return hit ? `${hit.toLocaleString('en-IN')} km of ${doing} in ${year}` : null;
}

// The city this run carried the year past, on the way down the country (data/journey.json;
// city to city in straight lines): "Srinagar to Agra run in 2026 · 839 km, on the way to Kanyakumari".
export function journeyStat(beforeM: number, afterM: number, year: number): string | null {
  const hit = JOURNEY.filter((c) => beforeM / 1000 < c.km && afterM / 1000 >= c.km).pop(), end = JOURNEY[JOURNEY.length - 1];
  return hit ? `${JOURNEY[0].name} to ${hit.name} run in ${year} · ${hit.km.toLocaleString('en-IN')} km${hit === end ? '' : `, on the way to ${end.name}`}` : null;
}
// A run's marks for the year: the round total, the city, or both on the rare run that crosses both.
export const yearMarks = (beforeM: number, afterM: number, year: number): string | null =>
  [milestoneStat(beforeM, afterM, year), journeyStat(beforeM, afterM, year)].filter(Boolean).join(' · ') || null;

// Everest (8,849 m) climbed again this year, on the ride that crosses it: "Everest × 2 climbed in 2026 · 17,804 m".
export function everestStat(beforeM: number, afterM: number, year: number): string | null {
  const k = Math.floor(afterM / 8849);
  return k >= 1 && k > Math.floor(beforeM / 8849) ? `Everest${k > 1 ? ` × ${k}` : ''} climbed in ${year} · ${Math.round(afterM).toLocaleString('en-IN')} m` : null;
}
