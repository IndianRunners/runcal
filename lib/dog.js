// The Indie on /routes/: how it is doing, from the runner's own runs and walks.
import { kindOf } from './wrap.js';

const DAY = 86400000, IST = 330 * 60000;
const day = (t) => Math.floor((t + IST) / DAY);
export const COLLARS = [[100, 'blue'], [500, 'green'], [1000, 'gold']];

export function dogOf(acts, now = Date.now()) {
  const foot = acts.filter((a) => ['run', 'walk'].includes(kindOf(a.sport_type)) && Date.parse(a.started_at) <= now);
  const last = foot.reduce((b, a) => (Date.parse(a.started_at) > Date.parse(b?.started_at ?? 0) ? a : b), null);
  const days = last ? day(now) - day(Date.parse(last.started_at)) : null;
  const year = new Date(now + IST).getUTCFullYear();
  const km = foot.filter((a) => new Date(Date.parse(a.started_at) + IST).getUTCFullYear() === year).reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;
  const mood = days === null || days > 6 ? 'asleep' : days > 2 ? 'waiting' : days > 0 ? 'ready' : 'running';
  return { mood, days, last, km, collar: COLLARS.filter(([at]) => km >= at).pop() || null, next: COLLARS.find(([at]) => km < at) || null };
}
