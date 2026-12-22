// What a race day says under the run, in place of the week, the month and the quote: what makes
// that race special (race-facts.json, each with the page that says so) and what the runner did.
// Only from their own runs and splits. A line that cannot be known is left out.
import type { Going } from './moments.ts';

const DAY = 86400000;
const istDay = (t: number) => new Date(t + 330 * 60000).toISOString().slice(0, 10);
const nth = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// The race's own distance in metres, or null for a "Dream Run". GPS reads a measured course a little short.
export const raceReachM = (distance: string | null): number | null => {
  const km = parseFloat(String(distance ?? '').replace(/[^\d.]/g, ''));
  return km > 0 ? km * 995 : null;
};

// The runs behind this one: from the day they said yes, or twelve weeks when that was only just or long ago.
export function roadLine(startedAt: string, since: string | null, runs: Array<{ started_at: string; distance_m: number }>): string | null {
  const at = Date.parse(startedAt), yes = Date.parse(since ?? ''), today = istDay(at);
  const days = Number.isFinite(yes) ? Math.round((Date.parse(today) - Date.parse(istDay(yes))) / DAY) : 0;
  const said = days >= 21 && days <= 365, from = said ? yes : at - 84 * DAY;
  const mine = runs.filter((r) => { const t = Date.parse(r.started_at); return t >= from && istDay(t) < today && Number(r.distance_m) >= 1000; }).map((r) => Number(r.distance_m));
  if (mine.length < 3) return null;
  const km = (m: number) => Math.round(m / 1000).toLocaleString('en-IN');
  return `${mine.length} runs and ${km(mine.reduce((a, b) => a + b, 0))} km in the ${said ? `${days} days since saying yes` : '12 weeks before'}, longest ${km(Math.max(...mine))} km`;
}

// How it was finished, from the whole km splits: the last half faster than the first, or the fastest km near the end.
export function finishLine(splits: unknown): string | null {
  const s = (Array.isArray(splits) ? splits : []).filter((x: any) => Number(x?.distance) >= 950).map((x: any) => Number(x?.elapsed_time ?? x?.moving_time));
  if (s.length < 5 || s.some((t) => !(t > 0))) return null;
  const h = Math.floor(s.length / 2), sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  const gain = Math.round(sum(s.slice(0, h)) - sum(s.slice(-h)));
  if (gain >= 10) return `Last ${h} km ${clock(gain)} faster than the first ${h}`;
  const best = s.indexOf(Math.min(...s)) + 1;
  return best > s.length * 0.9 ? `Fastest km of the day was km ${best} of ${s.length}` : null;
}

// km: the shortest distance the fact is true of, when it is about the route.
export type Facts = Record<string, { t: string; km?: number; src?: string }>;
// f.before: earlier runs at least this far, or null when their whole history is not in yet.
export function raceDayLines(race: Going, facts: Facts, f: {
  startedAt: string; distanceM: number; splits: unknown; before: number | null; runs: Array<{ started_at: string; distance_m: number }> | null;
}): string[] {
  const reach = raceReachM(race.distance), known = facts[race.slug ?? ''];
  // A route fact holds for the longer races only; the 5K may turn back before the lake.
  const fact = known && (!known.km || parseFloat(race.distance ?? '') >= known.km) ? known.t : null;
  // An unfinished race gets no line about its finish.
  const done = reach === null || f.distanceM >= reach;
  const again = reach !== null && reach >= 9900 && done && f.before !== null && f.before >= 1 && f.before < 20
    ? `${nth(f.before + 1)} run of ${parseFloat(race.distance!)} km or more` : null;
  const finish = done ? finishLine(f.splits) : null, road = f.runs ? roadLine(f.startedAt, race.since, f.runs) : null;
  return [fact && `📍 ${fact}`, again && `🏁 ${again}`, finish && `⚡ ${finish}`, road && `👣 ${road}`].filter((l): l is string => !!l);
}
