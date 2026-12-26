// The sums behind /tools/: the best hour to run, and races within reach.
import { RUN_TYPES, LONG, weeksTo } from './plan.js';

const DAY = 864e5;

// How much an hour asks of a runner; lower is better. Heat counts from 15°C felt, air from an index of 50.
export const strain = (h) => Math.max(0, h.feels - 15) * 4 + Math.max(0, (h.aqi ?? 50) - 50) * 0.4 + (h.rain ?? 0) * 0.3 + (h.light ? 0 : 12);

// Open-Meteo's two answers as one list: the next 24 hours, without the middle of the night.
export function hoursAhead(weather, air, nowHour) {
  const w = weather?.hourly, a = air?.hourly;
  if (!w?.time) return [];
  const at = new Map((a?.time || []).map((t, i) => [t, a.us_aqi?.[i] ?? null]));
  return w.time.map((t, i) => ({ t, hour: Number(t.slice(11, 13)), feels: w.apparent_temperature?.[i], rain: w.precipitation_probability?.[i] ?? null, light: w.is_day?.[i] === 1, aqi: at.get(t) ?? null }))
    .filter((h) => h.t >= nowHour && typeof h.feels === 'number').slice(0, 24)
    .filter((h) => h.hour >= 5 && h.hour <= 21);
}

const runsSince = (acts, days, now) => (acts || []).filter((a) => RUN_TYPES.includes(a.sport_type) && Date.parse(a.started_at) >= now - days * DAY);

// The hour (India clock) they start most runs, or null when there is no habit to speak of.
export function usualHour(acts, now = Date.now()) {
  const runs = runsSince(acts, 60, now);
  const n = new Map();
  for (const a of runs) { const h = new Date(Date.parse(a.started_at) + 5.5 * 36e5).getUTCHours(); n.set(h, (n.get(h) || 0) + 1); }
  const [hour, count] = [...n].sort((a, b) => b[1] - a[1])[0] || [];
  return runs.length >= 4 && count / runs.length >= 0.3 ? hour : null;
}

// Their longest run of the last six weeks, in whole km, or null.
export const longestRun = (acts, now = Date.now()) => Math.floor(Math.max(0, ...runsSince(acts, 42, now).map((a) => Number(a.distance_m || 0))) / 1000) || null;

const KM = { marathon: 42, 'half-marathon': 21, '10k': 10, '5k': 5 };
// The longest distance of a race they could get to from here: the long run grows by at most a tenth
// a week, every fourth week is lighter, and the last weeks are for rest, as in the training plan.
export function reach(race, longest, now = Date.now()) {
  if (!race.date || (race.discipline || 'run') !== 'run') return null;
  const weeks = weeksTo(race.date, now) - 1; // full weeks before race week
  for (const [bucket, km] of Object.entries(KM)) {
    if (!race.buckets.includes(bucket)) continue;
    const need = LONG[km];
    if (longest >= need) return { bucket, need, weeks, ready: true };
    const build = Math.max(0, weeks - (km === 42 ? 3 : 2));
    if (longest * 1.1 ** (build - Math.floor(build / 4)) >= need) return { bucket, need, weeks, ready: false };
  }
  return null;
}
