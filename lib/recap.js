// A week, month, quarter or year of a runner's own activities, summed for a share card.
// India time throughout: weeks start Monday, days turn at midnight IST.
import { startOfIST, todayIST, parts } from './dates.js';
import { RUN_TYPES } from './plan.js';

const IST = 330 * 60000, DAY = 86400000;
const RIDE = ['Ride', 'VirtualRide', 'EBikeRide', 'GravelRide', 'MountainBikeRide', 'EMountainBikeRide'];
const WALK = ['Walk'];
const STRENGTH = ['WeightTraining', 'Crossfit', 'HighIntensityIntervalTraining'];
// Distance sports first; strength and everything else (yoga, football, rowing...) count by time.
export const SPORTS = [['run', RUN_TYPES], ['ride', RIDE], ['hike', ['Hike']], ['walk', WALK], ['swim', ['Swim']], ['strength', STRENGTH], ['other', null]];
export const BY_TIME = ['strength', 'other'];
const sportOf = (t) => (SPORTS.find(([, ts]) => !ts || ts.includes(t)) || [])[0];
const dayOf = (t) => Math.floor((t + IST) / DAY);
const p = (t) => parts(todayIST(t));

// [start, end) of the period; last = the one before it.
export function bounds(unit, last = false, now = Date.now()) {
  const start = startOfIST(unit, now);
  if (!last) return [start, now];
  return [startOfIST(unit, start - 1), start];
}

export function recap(acts, unit, last = false, now = Date.now()) {
  const [from, to] = bounds(unit, last, now);
  const rows = acts.filter((a) => { const t = Date.parse(a.started_at); return t >= from && t < to; });
  const by = Object.fromEntries(SPORTS.map(([k]) => [k, { km: 0, n: 0, h: 0, up: 0 }]));
  let secs = 0, longest = 0;
  const days = new Set();
  for (const a of rows) {
    const k = sportOf(a.sport_type), m = Number(a.distance_m || 0);
    const sec = Number(a.moving_time_s || 0);
    by[k].km += m / 1000; by[k].n += 1; by[k].h += sec / 3600; by[k].up += Number(a.elevation_m || 0);
    secs += sec;
    if (k === 'run') longest = Math.max(longest, m / 1000);
    days.add(dayOf(Date.parse(a.started_at)));
  }
  // Best run of days in a row inside the period.
  let best = 0, cur = 0, prev = null;
  for (const d of [...days].sort((x, y) => x - y)) { cur = prev !== null && d === prev + 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; }
  // Bars: minutes moving, so a strength day shows too. A day each for a week
  // or a month, a week each for a quarter.
  const step = unit === 'quarter' || unit === 'year' ? 7 * DAY : DAY;
  const n = Math.ceil((nextStart(unit, from) - from) / step);
  const bars = Array.from({ length: n }, () => 0);
  for (const a of rows) { const i = Math.floor((Date.parse(a.started_at) - from) / step); if (i >= 0 && i < n) bars[i] += Number(a.moving_time_s || 0) / 60; }
  const a = p(from), z = p(nextStart(unit, from) - 1);
  const label = unit === 'week' ? `${a.day} ${a.mon} – ${z.day} ${z.mon} ${z.year}`
    : unit === 'month' ? `${a.monLong} ${a.year}` : unit === 'year' ? `${a.year}` : `${a.mon} – ${z.mon} ${z.year}`;
  const r = { unit, last, from, to, end: nextStart(unit, from), label, by, rows, count: rows.length, hours: secs / 3600, longest, active: days.size, best, bars };
  r.said = insights(acts, r);
  return r;
}

// The start of the period after the one starting at `from`.
function nextStart(unit, from) {
  if (unit === 'week') return from + 7 * DAY;
  const x = new Date(from + IST);
  const m = unit === 'month' ? 1 : unit === 'year' ? 12 : 3;
  return Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + m, 1) - IST;
}

const k1 = (v) => (v >= 100 ? Math.round(v).toLocaleString('en-IN') : v.toFixed(1).replace(/\.0$/, ''));
const hm = (h) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const WORD = { run: ['🏃', 'run', 'runs'], ride: ['🚴', 'ride', 'rides'], hike: ['🥾', 'hike', 'hikes'], walk: ['🚶', 'walk', 'walks'], swim: ['🏊', 'swim', 'swims'],
  strength: ['🏋️', 'strength session', 'strength sessions'], other: ['🤸', 'other session', 'other sessions'] };
export const title = (r, name) => `${name ? `${name}’s` : 'My'} ${r.unit}`;

// The same card as text: bold as WhatsApp writes it (*x*) or as Markdown (**x**).
export function recapText(r, name, style = 'whatsapp') {
  const b = style === 'markdown' ? '**' : '*';
  const lines = [`${b}${title(r, name)}${b} · ${r.label}`];
  for (const [k] of SPORTS) {
    const v = r.by[k];
    if (v.n) lines.push(`${WORD[k][0]} ${BY_TIME.includes(k) ? hm(v.h) : `${k1(v.km)} km`} · ${v.n} ${v.n === 1 ? WORD[k][1] : WORD[k][2]}${k === 'hike' && v.up >= 100 ? ` · ${Math.round(v.up).toLocaleString('en-IN')} m up` : ''}`);
  }
  if (r.count) lines.push(`⏱️ ${hm(r.hours)} moving${r.longest ? ` · longest run ${k1(r.longest)} km` : ''}`);
  if (r.best > 1) lines.push(`🔥 ${r.best} days in a row`);
  lines.push(...r.said.slice(0, 2).map((t) => `✨ ${t}`));
  lines.push('RunCal · runcal.link');
  return lines.join(style === 'markdown' ? '  \n' : '\n');
}
export { k1, hm };

// The period as a till receipt: [what, how much] a line. Each activity when they fit, else each sport; then the total.
export function receipt(r) {
  const amount = (k, km, h) => (BY_TIME.includes(k) || !km ? hm(h) : `${k1(km)} km`);
  const cap = (s) => s[0].toUpperCase() + s.slice(1);
  const items = r.rows.length <= 10
    ? [...r.rows].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at)).map((a) => {
      const k = sportOf(a.sport_type), d = p(Date.parse(a.started_at));
      return [`${d.day} ${d.mon}  ${cap(WORD[k][1])}`, amount(k, Number(a.distance_m || 0) / 1000, Number(a.moving_time_s || 0) / 3600)];
    })
    : SPORTS.filter(([k]) => r.by[k].n).map(([k]) => [`${r.by[k].n} × ${cap(WORD[k][r.by[k].n === 1 ? 1 : 2])}`, amount(k, r.by[k].km, r.by[k].h)]);
  const km = SPORTS.filter(([k]) => !BY_TIME.includes(k)).reduce((s, [k]) => s + r.by[k].km, 0);
  const total = [km > 0 && ['Total', `${k1(km)} km`], ['Moving', hm(r.hours)], r.longest > 0 && ['Longest run', `${k1(r.longest)} km`], ['Days out', String(r.active)]].filter(Boolean);
  return { items, total };
}

// What stands out in a period, each line true against their own history and
// most telling first. Nothing is said without enough of their past to back it.
const UNIT_WORD = { week: 'week', month: 'month', quarter: 'quarter', year: 'year' };
// A year has no earlier one to compare: the account page reads the last 366 days.
const BACK = { week: 12, month: 6, quarter: 3, year: 0 };
export function insights(acts, r) {
  if (!r.count) return [];
  const runs = r.by.run.n > 0;
  // Run km when they ran, else time moving: the same yardstick for every period.
  const size = (rows) => (runs ? rows.filter((a) => RUN_TYPES.includes(a.sport_type)).reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000
    : rows.reduce((s, a) => s + Number(a.moving_time_s || 0), 0) / 3600);
  const first = Math.min(...acts.map((a) => Date.parse(a.started_at)));
  const span = (from, to) => acts.filter((a) => { const t = Date.parse(a.started_at); return t >= from && t < to; });
  const mine = size(r.rows), u = UNIT_WORD[r.unit], out = [];

  // Earlier whole periods, newest first, only those their history covers.
  const past = [];
  for (let to = r.from, i = 0; i < BACK[r.unit]; i++) {
    const from = startOfIST(r.unit, to - 1);
    if (from < first) break;
    past.push(size(span(from, to))); to = from;
  }
  const what = runs ? 'km run' : 'hours moving';
  if (past.length && past.length >= Math.min(3, BACK[r.unit]) && mine > Math.max(...past) && mine > 0) out.push(`Biggest ${u} of the last ${past.length + 1}`);
  if (past[0] > 0 && mine >= past[0] * 1.1) {
    out.push(r.last || r.to >= r.end ? `Up ${Math.round((mine / past[0] - 1) * 100)}% on the ${u} before` : `Already past last ${u}’s ${runs ? `${k1(past[0])} km` : hm(past[0])}`);
  }
  // The longest run in 90 days, when they have 90 days to compare against.
  if (r.longest >= 5 && r.from - 90 * DAY >= first) {
    const before = span(r.from - 90 * DAY, r.from).filter((a) => RUN_TYPES.includes(a.sport_type));
    if (before.length && before.every((a) => Number(a.distance_m || 0) / 1000 < r.longest)) out.push(`Longest run in three months · ${k1(r.longest)} km`);
  }
  const days = Math.ceil((Math.min(r.end, r.to) - r.from) / DAY);
  if (r.unit === 'week' ? r.active >= 5 : r.active >= Math.max(12, days * 0.5)) out.push(`Moved on ${r.active} of ${days} days`);
  // Habits: when they go out, from three or more sessions.
  const hours = r.rows.map((a) => new Date(Date.parse(a.started_at) + IST).getUTCHours());
  const early = hours.filter((h) => h < 7).length, late = hours.filter((h) => h >= 19).length;
  if (r.count >= 3 && early / r.count >= 0.6) out.push(`Early bird · ${early} of ${r.count} out before 7 am`);
  else if (r.count >= 3 && late / r.count >= 0.6) out.push(`After dark · ${late} of ${r.count} after 7 pm`);
  if (r.by.hike.up >= 300) out.push(`${Math.round(r.by.hike.up).toLocaleString('en-IN')} m climbed on foot`);
  const wkend = r.rows.filter((a) => [0, 6].includes(new Date(Date.parse(a.started_at) + IST).getUTCDay())).length;
  if (r.unit !== 'week' && r.count >= 4 && wkend / r.count >= 0.6) out.push(`Weekend regular · ${wkend} of ${r.count} on Sat and Sun`);
  const kinds = SPORTS.filter(([k]) => r.by[k].n).length;
  if (kinds >= 3) out.push(`${kinds} sports in one ${u}`);
  return out;
}
