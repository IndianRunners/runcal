// The one extra line an activity can earn: it was race day, it was a run he
// hosted or joined, or it was his longest since signing up. Stated plainly,
// from rows that exist, and without our name on it.

const IST_MS = 330 * 60000;
const WEEK_MS = 7 * 86400000;
const istDay = (iso: string) => new Date(Date.parse(iso) + IST_MS).toISOString().slice(0, 10);

// The countdown is written on these days only, so it reads as a marker and
// not as a ticker under every run.
export const MILESTONES = [100, 50, 30, 21, 14, 7, 3, 2, 1];
export const isMilestone = (days: number | null) => days !== null && MILESTONES.includes(days);

export type Going = { name: string; date: string | null; distance: string | null; since: string | null };

// "Marathon day · Tata Mumbai Marathon". The word comes from the distance he
// signed up for, and falls back to "Race day".
// The name a race day earns: the race and the distance he signed up for.
export function raceTitle(startedAt: string, going: Going[]): string | null {
  const day = istDay(startedAt);
  const race = going.find((g) => g.date === day);
  if (!race) return null;
  return race.distance ? `${race.name} · ${race.distance}` : race.name;
}

// Whether the name may be changed: only ours, only once, and never after he
// has renamed it himself.
export function titleDecision(
  currentName: string,
  wanted: string | null,
  recorded: string | null,
  locked: boolean,
): 'leave' | 'write' | 'lock' {
  if (!wanted || locked) return 'leave';
  if (currentName === wanted) return 'leave';              // already what it should be
  if (recorded && currentName !== recorded) return 'lock'; // he renamed ours
  return 'write';
}

// Strava's own name for an untouched activity ("Morning Run", "Lunch Gravel
// Ride"). Only these may take a moment as their name: one he wrote never does.
export const isDefaultName = (name: string) =>
  /^(Morning|Lunch|Afternoon|Evening|Night) (Trail |Virtual |Gravel |Mountain Bike |E-Bike |E-Mountain Bike )?(Run|Ride|Walk|Hike)$/i.test(name.trim());

// The name a moment earns: the moment itself, while the name is still Strava's
// default or the one we gave it before.
export function momentTitle(moment: string | null, name: string, recorded: string | null): string | null {
  return moment && (isDefaultName(name) || (recorded !== null && name === recorded)) ? moment : null;
}

// The name this activity should carry, if any. Each kind of name has its own
// switch: race day by the race-day switch, a moment by the moments switch.
export function nameFor(raceName: string | null, moment: string | null, name: string, recorded: string | null,
  on: { race: boolean; moments: boolean }): string | null {
  if (raceName) return on.race ? raceName : null;
  return on.moments ? momentTitle(moment, name, recorded) : null;
}

export function raceDayLine(startedAt: string, going: Going[]): string | null {
  const day = istDay(startedAt);
  const race = going.find((g) => g.date === day);
  if (!race) return null;
  const d = (race.distance ?? '').toUpperCase();
  const word = d.startsWith('42') ? 'Marathon day' : d.startsWith('21') ? 'Half marathon day' : 'Race day';
  return `${word} · ${race.name}`;
}

export type GroupRun = {
  kind: string; starts_at: string; duration_min: number; repeats_weekly: boolean; repeat_until?: string | null;
  hosted_by: string | null; host_name: string | null; joined: number;
};

// A run he hosted or joined that this activity started close to. A weekly run
// matches on its own weekday.
export function matchRun(startedAt: string, runs: GroupRun[], slackMs = 90 * 60000): GroupRun | null {
  const t = Date.parse(startedAt);
  for (const r of runs) {
    const s = Date.parse(r.starts_at);
    if (!Number.isFinite(s) || t < s - slackMs) continue;
    // A weekly run that has ended is over: its last day is the last it can match.
    if (r.repeats_weekly && r.repeat_until && istDay(startedAt) > String(r.repeat_until).slice(0, 10)) continue;
    const off = r.repeats_weekly ? (((t - s) % WEEK_MS) + WEEK_MS) % WEEK_MS : t - s;
    const near = Math.min(off, r.repeats_weekly ? WEEK_MS - off : Infinity);
    if (near <= slackMs) return r;
  }
  return null;
}

// "Shakeout run · hosted by Deccan Striders x Pune Roadrunners · 14 friends made"
export function groupRunLine(r: GroupRun, hostedByMe: boolean): string {
  const what = r.kind === 'shakeout' ? 'Shakeout run' : r.kind === 'birthday' ? 'Birthday run' : r.kind === 'ride' ? 'Group ride' : 'Group run';
  const who = r.hosted_by?.trim() || (hostedByMe ? null : r.host_name?.trim()) || null;
  const friends = r.joined > 0 ? `${r.joined} ${r.joined === 1 ? 'friend' : 'friends'} made` : null;
  return [what, who && `hosted by ${who}`, friends].filter(Boolean).join(' · ');
}

// A ride's own moment: a hundred kilometres, or the longest of the month once
// there are at least two earlier rides to beat.
export function rideMoment(distanceM: number, earlierThisMonth: number[]): string | null {
  if (distanceM >= 100000) return 'Century ride';
  if (earlierThisMonth.length >= 2 && earlierThisMonth.every((m) => m < distanceM)) return 'Longest ride this month';
  return null;
}

// Longest run since he said he was going, and only when there is an earlier
// run in that stretch to be longer than.
export function longestSinceLine(distanceM: number, startedAt: string, race: Going | null, earlier: Array<{ started_at: string; distance_m: number }>): string | null {
  if (!race?.since || !(distanceM > 0)) return null;
  const from = Date.parse(race.since), t = Date.parse(startedAt);
  const before = earlier.filter((a) => { const x = Date.parse(a.started_at); return x >= from && x < t; });
  if (!before.length || before.some((a) => Number(a.distance_m || 0) >= distanceM)) return null;
  return `Longest run since signing up for ${race.name}`;
}
