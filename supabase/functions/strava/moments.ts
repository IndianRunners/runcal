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
// The race he is going to on that day, if this activity can be it: a warm-up
// or a shakeout under half the race distance is not the race.
function raceOn(startedAt: string, going: Going[], distanceM?: number): Going | null {
  const day = istDay(startedAt);
  const race = going.find((g) => g.date === day);
  if (!race) return null;
  const km = parseFloat(String(race.distance ?? '').replace(/[^\d.]/g, ''));
  if (distanceM !== undefined && km > 0 && distanceM < km * 500) return null;
  return race;
}

// The name a race day earns: the race and the distance he signed up for.
export function raceTitle(startedAt: string, going: Going[], distanceM?: number): string | null {
  const race = raceOn(startedAt, going, distanceM);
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
  /^(Morning|Lunch|Afternoon|Evening|Night) (Trail |Virtual |Gravel |Mountain Bike |E-Bike |E-Mountain Bike )?(Run|Ride|Walk|Hike|Swim)$/i.test(name.trim());

// The name a moment earns: the moment itself, while the name is still Strava's
// default or the one we gave it before.
export function momentTitle(moment: string | null, name: string, recorded: string | null): string | null {
  return moment && (isDefaultName(name) || (recorded !== null && name === recorded)) ? moment : null;
}

// The name this activity should carry, if any. Each kind of name has its own
// switch: race day by the race-day switch, a moment by the moments switch.
export function nameFor(raceName: string | null, moment: string | null, name: string, recorded: string | null,
  on: { race: boolean; moments: boolean }, smart: string | null = null): string | null {
  const ours = isDefaultName(name) || (recorded !== null && name === recorded);
  // A name he wrote is his, race day or not: only Strava's own, or the one we gave, may change.
  if (raceName) return on.race && ours ? raceName : null;
  // A moment first; with no moment, a name made of the day's own facts, if he asked for those.
  return (on.moments ? momentTitle(moment, name, recorded) : null) ?? (smart && ours ? smart : null);
}

export function raceDayLine(startedAt: string, going: Going[], distanceM?: number): string | null {
  const race = raceOn(startedAt, going, distanceM);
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

// A distance reached for the first time, from his whole Strava history. Only
// called once that history is all here; otherwise "first" could be wrong.
// GPS reads a measured course a little short, hence the half a percent.
const FIRSTS = {
  run: [[50000, 'First ultra'], [42195, 'First marathon'], [21097.5, 'First half marathon'], [10000, 'First 10K']],
  ride: [[200000, 'First 200K ride'], [100000, 'First 100K ride'], [50000, 'First 50K ride']],
  walk: [] as Array<[number, string]>,
  // The swim legs of a full, a half and an Olympic triathlon.
  swim: [[3800, 'First 3.8K swim'], [1900, 'First 1.9K swim'], [1500, 'First 1.5K swim']],
} as Record<'run' | 'ride' | 'walk' | 'swim', Array<[number, string]>>;
// The shortest distance that can be a first of this kind, so only those rows need reading.
export const firstFloorM = (kind: 'run' | 'ride' | 'walk' | 'swim') => Math.min(Infinity, ...FIRSTS[kind].map(([m]) => m * 0.995));
export function firstMoment(kind: 'run' | 'ride' | 'walk' | 'swim', distanceM: number, earlierM: number[]): string | null {
  for (const [m, label] of FIRSTS[kind]) {
    const reach = m * 0.995;
    if (distanceM >= reach) return earlierM.some((e) => e >= reach) ? null : label;
  }
  return null;
}

// Fixed-date days of the Indian year, and the two that close and open it.
const DAYS: Record<string, string> = {
  '01-01': 'New Year’s Day', '01-26': 'Republic Day', '08-15': 'Independence Day',
  '10-02': 'Gandhi Jayanti', '12-25': 'Christmas', '12-31': 'New Year’s Eve',
};
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// Words for the hour it started, in India. Each bucket has a few, so names do not repeat.
const WHEN: Array<[number, string[]]> = [
  [5, ['Pre-dawn', 'Before-dawn', 'Dark-o’clock']], [7, ['Dawn', 'First-light', 'Sunrise']],
  [11, ['Morning', 'Breakfast', 'Mid-morning']], [15, ['Midday', 'Noon', 'Lunch-hour']],
  [18, ['Afternoon', 'Post-lunch', 'Late-afternoon']], [20, ['Evening', 'Sunset', 'Dusk']],
  [24, ['Night', 'Late-night', 'Moonlight']],
];

export type TitleFacts = {
  kind: 'run' | 'ride' | 'walk' | 'swim'; hike?: boolean; distanceM: number; startedAt: string; elevationM?: number | null;
  streakDays?: number | null; race?: { name: string; days: number } | null;
  feel?: Feel; wx?: { c: number; rh: number | null; aqi: number | null } | null;
};

// How a run compares with his own last four weeks: long next to his usual
// distance, else quick or easy next to his usual pace. Needs four runs to say.
export type Feel = 'long' | 'quick' | 'easy' | null;
export function feelOf(run: { distance_m: number; moving_time_s: number }, earlier: Array<{ distance_m: number; moving_time_s: number | null }>): Feel {
  const ok = earlier.filter((a) => a.distance_m >= 1000 && Number(a.moving_time_s) > 0);
  if (ok.length < 4 || !(run.distance_m >= 1000) || !(run.moving_time_s > 0)) return null;
  const mid = (xs: number[]) => { const v = [...xs].sort((a, b) => a - b); return v[Math.floor(v.length / 2)]; };
  const dist = mid(ok.map((a) => a.distance_m)), pace = mid(ok.map((a) => Number(a.moving_time_s) / a.distance_m));
  const mine = run.moving_time_s / run.distance_m;
  if (run.distance_m >= 8000 && run.distance_m >= dist * 1.5) return 'long';
  if (mine <= pace * 0.94) return 'quick';
  if (mine >= pace * 1.08) return 'easy';
  return null;
}

// A name for an activity that still has Strava's own, made only of what is
// true of it: the day, the hour, the distance, the climbing, a streak, the
// next race. Picked from the activity id, so a refresh gives the same name.
export function smartTitle(f: TitleFacts, seed: number): string | null {
  if (!(f.distanceM > 0) || !f.startedAt) return null;
  const local = new Date(Date.parse(f.startedAt) + IST_MS);
  const hour = local.getUTCHours();
  // FNV-1a over the id as text: Strava ids are past the size plain multiplication keeps exact.
  const roll = (n: number, salt: number) => {
    let h = 2166136261;
    for (const ch of `${seed}:${salt}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return (h >>> 0) % n;
  };
  const km = f.distanceM / 1000;
  const dist = f.kind === 'ride' ? `${Math.round(km)}K`
    : f.kind === 'run' && km >= 42.0 && km < 43.5 ? 'Marathon'
    : f.kind === 'run' && km >= 21.0 && km < 22 ? 'Half'
    : km >= 9.95 && km < 10.3 ? '10K' : km >= 4.95 && km < 5.3 ? '5K'
    : km < 1 ? `${Math.round(f.distanceM / 10) * 10} m`
    : `${km < 10 ? km.toFixed(1).replace(/\.0$/, '') : Math.round(km)}K`;
  // A hike with real climbing is a trek.
  const climb = Math.round((f.elevationM ?? 0) / 10) * 10;
  const noun = f.kind === 'walk' ? (f.hike ? (climb >= 300 ? 'trek' : 'hike') : 'walk') : f.kind;
  // A swim reads in metres up to a kilometre: "800 m swim", then "1.5K swim".
  if (f.kind === 'swim' && km < 1) return `${WEEKDAYS[local.getUTCDay()]} ${Math.round(f.distanceM / 50) * 50} m swim`;
  const whenSet = WHEN.find(([h]) => hour < h)![1];
  const when = whenSet[roll(whenSet.length, 1)];
  const day = DAYS[local.toISOString().slice(5, 10)] ?? WEEKDAYS[local.getUTCDay()];
  // 15 m of climbing per km is a hilly run; rides need more to count.
  const perKm = (f.elevationM ?? 0) / Math.max(km, 0.1);
  // And 50 m at least, so a flight of stairs on a short walk is not a hill.
  const hilly = (f.elevationM ?? 0) >= 50 && perKm >= (f.kind === 'ride' ? 10 : 15);
  // Words that are true of this one: against his own recent runs, and the air at the start.
  const w = f.wx;
  const adj = [
    ...(f.feel === 'long' ? ['long', 'big'] : f.feel === 'quick' ? ['quick', 'brisk'] : f.feel === 'easy' ? ['easy', 'gentle'] : []),
    ...(w && w.c >= 35 ? ['scorching', 'sweltering'] : w && w.c >= 30 ? ['hot', 'warm'] : w && w.c <= 12 ? ['chilly', 'cold'] : []),
    ...(w?.rh != null && w.rh >= 85 ? ['humid', 'muggy'] : []),
    ...(w?.aqi != null && w.aqi >= 150 ? ['smoggy', 'hazy'] : []),
  ];
  const mood = adj.length && roll(3, 4) ? `${adj[roll(adj.length, 5)]} ` : '';
  const what = `${mood}${hilly ? (roll(2, 2) ? 'hilly ' : 'hill ') : ''}${dist}`;
  const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);

  const forms = [
    `${day} ${what} ${noun}`,
    `${when} ${what} ${noun}`,
    `${day} ${when.toLowerCase()} ${what}`,
    `${cap(what)} ${noun}, ${day} ${hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening'}`,
    `${when} ${what} on ${DAYS[local.toISOString().slice(5, 10)] ? '' : 'a '}${day}`,
  ];
  let name = forms[roll(forms.length, 3)];

  // One tail at most, and the one that matters most: the race, then the streak.
  const r = f.race;
  if (r && r.days === 1 && f.kind === 'run' && km < 8) name = `Race-eve ${dist} shakeout · ${r.name}`;
  else if (r && r.days >= 1 && r.days <= 14) name += ` · ${r.days === 1 ? 'race tomorrow' : `${r.days} days to ${r.name}`}`;
  else if (f.streakDays && f.streakDays >= 3) name += ` · day ${f.streakDays} of the streak`;
  else if (f.hike && climb >= 150) name += ` · ${climb.toLocaleString('en-IN')} m up`;
  return name.length > 80 ? name.slice(0, 80).replace(/\s+\S*$/, '') : name;
}

// A run that starts within half an hour of a ride ending is a brick; a run
// before that ride too makes it a duathlon session. Only from what he recorded:
// end times come from moving time, which is never longer than the real gap.
export type Leg = { sport_type: string; started_at: string; moving_time_s: number | null; distance_m: number };
const RIDES = ['Ride', 'VirtualRide', 'EBikeRide', 'GravelRide', 'MountainBikeRide', 'EMountainBikeRide'];
const RUNS = ['Run', 'VirtualRun', 'TrailRun'];
const fmtKm = (m: number, ride: boolean) => {
  const km = m / 1000;
  return ride || km >= 10 ? `${Math.round(km)}K` : `${km.toFixed(1).replace(/\.0$/, '')}K`;
};
export function brickLine(run: { started_at: string; distance_m: number }, earlier: Leg[], gapMs = 30 * 60000): string | null {
  const ends = (l: Leg) => Date.parse(l.started_at) + Number(l.moving_time_s || 0) * 1000;
  const right = (l: Leg, before: number) => { const g = before - ends(l); return g >= -2 * 60000 && g <= gapMs; };
  const start = Date.parse(run.started_at);
  const ride = earlier.filter((l) => RIDES.includes(l.sport_type) && right(l, start)).sort((a, b) => ends(b) - ends(a))[0];
  if (!ride) return null;
  const first = earlier.filter((l) => RUNS.includes(l.sport_type) && right(l, Date.parse(ride.started_at)))[0];
  const legs = `${fmtKm(ride.distance_m, true)} ride → ${fmtKm(run.distance_m, false)} run`;
  return first ? `Duathlon session · ${fmtKm(first.distance_m, false)} run → ${legs}` : `Brick · ${legs}`;
}
