// A week, month or quarter of a runner's own activities, summed for a share card.
// India time throughout: weeks start Monday, days turn at midnight IST.
import { startOfIST, todayIST, parts } from './dates.js';
import { RUN_TYPES } from './plan.js';

const IST = 330 * 60000, DAY = 86400000;
const RIDE = ['Ride', 'VirtualRide', 'EBikeRide', 'GravelRide', 'MountainBikeRide', 'EMountainBikeRide'];
const WALK = ['Walk', 'Hike'];
const STRENGTH = ['WeightTraining', 'Crossfit', 'HighIntensityIntervalTraining'];
// Distance sports first; strength and everything else (yoga, football, rowing...) count by time.
export const SPORTS = [['run', RUN_TYPES], ['ride', RIDE], ['walk', WALK], ['swim', ['Swim']], ['strength', STRENGTH], ['other', null]];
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
  const by = Object.fromEntries(SPORTS.map(([k]) => [k, { km: 0, n: 0, h: 0 }]));
  let secs = 0, longest = 0;
  const days = new Set();
  for (const a of rows) {
    const k = sportOf(a.sport_type), m = Number(a.distance_m || 0);
    const sec = Number(a.moving_time_s || 0);
    by[k].km += m / 1000; by[k].n += 1; by[k].h += sec / 3600;
    secs += sec;
    if (k === 'run') longest = Math.max(longest, m / 1000);
    days.add(dayOf(Date.parse(a.started_at)));
  }
  // Best run of days in a row inside the period.
  let best = 0, cur = 0, prev = null;
  for (const d of [...days].sort((x, y) => x - y)) { cur = prev !== null && d === prev + 1 ? cur + 1 : 1; best = Math.max(best, cur); prev = d; }
  // Bars: minutes moving, so a strength day shows too. A day each for a week
  // or a month, a week each for a quarter.
  const step = unit === 'quarter' ? 7 * DAY : DAY;
  const n = Math.ceil((nextStart(unit, from) - from) / step);
  const bars = Array.from({ length: n }, () => 0);
  for (const a of rows) { const i = Math.floor((Date.parse(a.started_at) - from) / step); if (i >= 0 && i < n) bars[i] += Number(a.moving_time_s || 0) / 60; }
  const a = p(from), z = p(nextStart(unit, from) - 1);
  const label = unit === 'week' ? `${a.day} ${a.mon} – ${z.day} ${z.mon} ${z.year}`
    : unit === 'month' ? `${a.monLong} ${a.year}` : `${a.mon} – ${z.mon} ${z.year}`;
  return { unit, last, from, to, label, by, count: rows.length, hours: secs / 3600, longest, active: days.size, best, bars };
}

// The start of the period after the one starting at `from`.
function nextStart(unit, from) {
  if (unit === 'week') return from + 7 * DAY;
  const x = new Date(from + IST);
  const m = unit === 'month' ? 1 : 3;
  return Date.UTC(x.getUTCFullYear(), x.getUTCMonth() + m, 1) - IST;
}

const k1 = (v) => (v >= 100 ? Math.round(v).toLocaleString('en-IN') : v.toFixed(1).replace(/\.0$/, ''));
const hm = (h) => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
const WORD = { run: ['🏃', 'run', 'runs'], ride: ['🚴', 'ride', 'rides'], walk: ['🚶', 'walk', 'walks'], swim: ['🏊', 'swim', 'swims'],
  strength: ['🏋️', 'strength session', 'strength sessions'], other: ['🤸', 'other session', 'other sessions'] };
export const title = (r, name) => `${name ? `${name}’s` : 'My'} ${r.unit === 'quarter' ? 'quarter' : r.unit}`;

// The same card as text: bold as WhatsApp writes it (*x*) or as Markdown (**x**).
export function recapText(r, name, style = 'whatsapp') {
  const b = style === 'markdown' ? '**' : '*';
  const lines = [`${b}${title(r, name)}${b} · ${r.label}`];
  for (const [k] of SPORTS) {
    const v = r.by[k];
    if (v.n) lines.push(`${WORD[k][0]} ${BY_TIME.includes(k) ? hm(v.h) : `${k1(v.km)} km`} · ${v.n} ${v.n === 1 ? WORD[k][1] : WORD[k][2]}`);
  }
  if (r.count) lines.push(`⏱️ ${hm(r.hours)} moving${r.longest ? ` · longest run ${k1(r.longest)} km` : ''}`);
  if (r.best > 1) lines.push(`🔥 ${r.best} days in a row`);
  lines.push('RunCal · runcal.link');
  return lines.join(style === 'markdown' ? '  \n' : '\n');
}
export { k1, hm };
