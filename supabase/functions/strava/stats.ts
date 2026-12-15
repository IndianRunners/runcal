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

// ---------------------------------------------------------------------------
// The line under a run is built from a few small parts: which of his numbers,
// and how each is worded. The parts multiply, so two runners, or two runs by
// the same runner, rarely read the same; and every part is still only a number
// from his own runs.

// A small, stable mix of the activity id, so the choice for one activity never
// changes on a refresh, and neighbouring ids do not walk through the options in
// step.
export function mix(seed: number, salt = 0): number {
  let h = (Math.abs(Math.trunc(seed)) % 4294967291) ^ Math.imul(salt + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

export type Run = { started_at: string; distance_m: number };
// One fact, in every way it may be worded. All wordings say the same thing.
export type Fact = { kind: string; forms: string[] };

const km = (m: number) => Math.round(m / 1000);

// Everything true that can be said about his recent running. A fact that has
// nothing worth saying is simply not in the list.
export function facts(rows: Run[], now = Date.now()): Fact[] {
  const out: Fact[] = [];
  const recent = rows.filter((r) => Date.parse(r.started_at) >= now - WINDOW_DAYS * DAY_MS);
  const dist = recent.map((r) => Number(r.distance_m || 0));

  if (recent.length) {
    const d = distanceStat(dist);
    out.push({ kind: 'count', forms: [d, d.replace(' this month', ` in ${WINDOW_DAYS} days`), `${WINDOW_DAYS} days, ${d.replace(' this month', '')}`] });
  }
  const total = km(dist.reduce((a, b) => a + b, 0));
  if (total >= 5) out.push({ kind: 'volume', forms: [`${total} km this month`, `${total} km in ${WINDOW_DAYS} days`, `${WINDOW_DAYS} days, ${total} km`] });
  const longest = km(Math.max(0, ...dist));
  if (longest >= 5 && recent.length >= 2) out.push({ kind: 'longest', forms: [`longest ${longest} km this month`, `a ${longest} km long run this month`, `${longest} km the longest in ${WINDOW_DAYS} days`] });

  const today = dayKey(now);
  const week = rows.filter((r) => today - dayKey(Date.parse(r.started_at)) < 7).length;
  if (week >= 2) out.push({ kind: 'week', forms: [`${week} runs in 7 days`, `${week} runs in a week`, `7 days, ${week} runs`] });

  const days = daysUnbroken(rows.map((r) => r.started_at), now);
  const weeks = unbrokenWeeks(rows.map((r) => r.started_at), now);
  if (days >= 3) out.push({ kind: 'streak', forms: [`${days} days unbroken`, `${days} days in a row`, `day ${days} without a miss`] });
  else if (weeks >= 2) out.push({ kind: 'streak', forms: [`${weeks} weeks unbroken`, `${weeks} weeks in a row`, `week ${weeks} without a miss`] });

  const year = rows.filter((r) => Date.parse(r.started_at) >= now - 365 * DAY_MS);
  const yearKm = km(year.reduce((a, r) => a + Number(r.distance_m || 0), 0));
  if (yearKm >= 100 && year.length > recent.length) out.push({ kind: 'year', forms: [`${yearKm} km in a year`, `${yearKm} km in 12 months`, `a year, ${yearKm} km`] });
  return out;
}

// Up to n facts for one activity, each in one wording. Same activity, same
// choice, every time.
export function pickFacts(pool: Fact[], seed: number, n = 2): string[] {
  const left = [...pool];
  const out: string[] = [];
  for (let i = 0; i < n && left.length; i += 1) {
    const f = left.splice(mix(seed, i) % left.length, 1)[0];
    out.push(f.forms[mix(seed, 10 + i) % f.forms.length]);
  }
  return out;
}
