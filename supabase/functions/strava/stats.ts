// The two stats that go in the activity block. One of each kind, chosen so the
// line changes as his running changes, and never claims anything that is not in
// the data.
//
// The window for the distance stats is this one constant. Changing it to all
// time is a one-line change here and nowhere else.
export const WINDOW_DAYS = 30;

const DAY_MS = 86400000;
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
  const weekOf = (ms: number) => Math.floor((ms + 3 * DAY_MS) / (7 * DAY_MS));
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
  if (d >= 3) return `${d} days unbroken`;
  const w = unbrokenWeeks(dates, now);
  if (w >= 2) return `${w} weeks unbroken`;
  return null;
}

// A run counts in one bracket only: a 12K run is one 10K run, not a 10K and a
// 5K.
export function distanceStat(distancesM: number[]): string {
  const tens = distancesM.filter((m) => m >= 10000).length;
  if (tens >= 1) return `${plural(tens, 'run', 'runs')} of 10K this month`;
  const fives = distancesM.filter((m) => m >= 5000).length;
  if (fives >= 1) return `${plural(fives, 'run', 'runs')} of 5K this month`;
  return `${plural(distancesM.length, 'run', 'runs')} this month`;
}
