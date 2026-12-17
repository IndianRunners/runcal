// Strava, part two: the OAuth exchange, the token refresh and the cached
// activity pull. Everything here runs inside the Supabase project, so the
// client secret lives in the function's secret store and the service role key
// never leaves it. Nothing in the browser calls Strava.
//
// STRAVA_API_BASE exists so the tests can point the whole thing at a stub.

export const API_BASE = () => Deno.env.get('STRAVA_API_BASE') ?? 'https://www.strava.com';
export const CLIENT_ID = () => Deno.env.get('STRAVA_CLIENT_ID') ?? '';
const CLIENT_SECRET = () => Deno.env.get('STRAVA_CLIENT_SECRET') ?? '';

// 100 reads / 15 min, 1,000 a day. One pull of 30 activities is one read.
export const MIN_SYNC_GAP_MS = 10 * 60 * 1000;

// Strava's mobile endpoint fires an intent on Android and the strava:// scheme
// on iOS, so a runner approves inside the app they are already signed into. The
// redirect still comes back to the site in the browser.
export function authorizeUrl(redirect: string, state: string, scope = 'read,activity:read', mobile = false): string {
  const u = new URL(mobile ? '/oauth/mobile/authorize' : '/oauth/authorize', API_BASE());
  u.searchParams.set('client_id', CLIENT_ID());
  u.searchParams.set('redirect_uri', redirect);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('approval_prompt', 'auto');
  u.searchParams.set('scope', scope);
  u.searchParams.set('state', state);
  return u.toString();
}

export type Tokens = {
  access_token: string; refresh_token: string; expires_at: number; scope?: string;
  athlete_id?: number; athlete_name?: string; athlete_city?: string;
};

export async function exchangeCode(code: string): Promise<Tokens> {
  const res = await fetch(new URL('/oauth/token', API_BASE()), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_id: CLIENT_ID(), client_secret: CLIENT_SECRET(),
      code, grant_type: 'authorization_code',
    }),
  });
  if (!res.ok) throw new Error(`token exchange failed: ${res.status}`);
  const j = await res.json();
  const name = [j.athlete?.firstname, j.athlete?.lastname].filter(Boolean).join(' ').trim();
  return {
    access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at,
    scope: j.scope, athlete_id: j.athlete?.id,
    athlete_name: name || undefined, athlete_city: j.athlete?.city || undefined,
  };
}

export async function refreshTokens(refreshToken: string): Promise<Tokens> {
  const res = await fetch(new URL('/oauth/token', API_BASE()), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_id: CLIENT_ID(), client_secret: CLIENT_SECRET(),
      refresh_token: refreshToken, grant_type: 'refresh_token',
    }),
  });
  if (!res.ok) throw new Error(`refresh failed: ${res.status}`);
  const j = await res.json();
  return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, scope: j.scope };
}

// What was actually granted, not what was asked for.
export function grantedScopes(t: Tokens): string[] {
  return (t.scope ?? '').split(/[,\s]+/).filter(Boolean);
}
// read_all is the wider read grant and it does not imply the plain one as a
// token, so accept either: both let us read the runner's own activities.
export const canReadActivities = (t: Tokens) => {
  const s = grantedScopes(t);
  return s.includes('activity:read') || s.includes('activity:read_all');
};

export type Activity = {
  id: number; name: string; sport_type?: string; type?: string;
  start_date: string; distance: number; moving_time: number; splits_metric?: unknown;
  total_elevation_gain?: number;
  // The summary already carries the route shape; we keep it so the browser can
  // draw the run without another request.
  map?: { summary_polyline?: string | null };
  photos?: { primary?: { urls?: Record<string, string> } };
};

// One page, newest first. One read against the limit.
export async function pullActivities(accessToken: string, perPage = 30, beforeMs?: number): Promise<Activity[]> {
  const u = new URL('/api/v3/athlete/activities', API_BASE());
  u.searchParams.set('per_page', String(perPage));
  u.searchParams.set('page', '1');
  if (beforeMs) u.searchParams.set('before', String(Math.floor(beforeMs / 1000)));
  const res = await fetch(u, { headers: { authorization: `Bearer ${accessToken}` } });
  if (res.status === 429) throw new Error('strava rate limit reached, try again in 15 minutes');
  if (!res.ok) throw new Error(`activity pull failed: ${res.status}`);
  return await res.json();
}

// The block we own in a runner's activity description. Append once, and after
// that replace only our own lines in place: nothing he wrote is ever moved,
// reordered or rewritten. Plain text, because that is all Strava stores: one
// small mark leads each line, so the block reads at a glance.
export const CREDIT = '↳ RunCal.link · India’s race calendar';
// Any block of ours: this credit, the shorter one before it, or the oldest wording.
export const hasOurBlock = (text: string) => text.includes('↳ RunCal.link') || text.includes('Powered by RunCal.link');
const MARK = { splits: '⚡', run: '🏃', ride: '🚴', walk: '🚶', swim: '🏊', moment: '🏅', countdown: '🗓️', streak: '🔥', quote: '💬', goal: '🎯', weather: '🌡️' } as const;
const quoteLine = (q: Quote | null) => q?.t && q?.a ? `${MARK.quote} “${q.t.replace(/^["“”]+|["“”]+$/g, '')}” — ${q.a}` : null;
// Strava caps a description; ours is trimmed long before his text is touched.
export const MAX_DESCRIPTION = 5000;
const MAX_BLOCK = 400;

export type Quote = { t: string; a: string };

// One quote per activity, chosen from the activity id so it never re-rolls on a
// later refresh.
// `used` holds the quotes this runner has already had: the pick walks on from
// its place to the next one he has not seen, and only repeats once he has had
// them all.
export function pickQuote(quotes: Quote[], seed: number, used: Set<string> = new Set()): Quote | null {
  if (!quotes.length) return null;
  // Spread neighbouring activity ids across the bank instead of walking it in order.
  const start = Math.abs(Math.trunc(seed) * 2654435761 % 4294967291) % quotes.length;
  for (let k = 0; k < quotes.length; k += 1) {
    const q = quotes[(start + k) % quotes.length];
    if (!used.has(q.t)) return q;
  }
  return quotes[start] ?? null;
}


export type RoadBlockInput = {
  days: number | null;
  raceName: string | null;
  distance: string;   // "4 runs of 10K this month"
  week?: string | null; // "24.5 km this week", once there is more than one run in it
  splits?: string | null; // "6K @ 7:32 → 2K @ 6:05 → 350 m @ 8:40", when the run has clear parts
  streak: string | null; // "12 days unbroken", or null
  moment?: string | null; // "Marathon day · Tata Mumbai Marathon": first, and never tagged
  countdown?: boolean;    // false keeps the days out on a day that is not a milestone
  goal?: string | null;   // "112 of 150 km this month", when he has set one
  weather?: string | null; // "29°C · humid 78% · AQI 142"
};
const goalLine = (g?: string | null) => g ? [`${MARK.goal} ${g}`] : [];

// The weather where and when the activity started, from Open-Meteo: "29°C · humid 78% · AQI 142".
// Humidity only when it is worth saying (70% and up).
export type Weather = { c: number; rh: number | null; aqi: number | null };
export function weatherLine(w: Weather | null): string | null {
  if (!w || !Number.isFinite(w.c)) return null;
  return [`${Math.round(w.c)}°C`, w.rh != null && w.rh >= 70 ? `humid ${Math.round(w.rh)}%` : null, w.aqi != null ? `AQI ${Math.round(w.aqi)}` : null]
    .filter(Boolean).join(' · ');
}
// The value for the UTC hour an activity started in, from Open-Meteo's hourly arrays.
export function atHour(times: string[] | undefined, values: Array<number | null> | undefined, startIso: string): number | null {
  const i = (times ?? []).indexOf(`${new Date(startIso).toISOString().slice(0, 13)}:00`);
  const v = i >= 0 ? values?.[i] : null;
  return v == null || !Number.isFinite(Number(v)) ? null : Number(v);
}
const weatherLines = (w?: string | null) => w ? [`${MARK.weather} ${w}`] : [];

// The numbers lead; a race ahead adds the countdown, no race adds one short
// quote. Never a half-written block: the streak drops out when there is not
// one worth stating.
export function roadBlock(input: RoadBlockInput, quote: Quote | null): string {
  const lines: string[] = [];
  if (input.moment) lines.push(`${MARK.moment} ${input.moment}`);
  if (input.splits) lines.push(`${MARK.splits} ${input.splits}`);
  lines.push(`${MARK.run} ${[input.week, input.distance, input.streak].filter(Boolean).join(' · ')}`);
  lines.push(...weatherLines(input.weather));
  lines.push(...goalLine(input.goal));
  if (input.raceName && input.days !== null && input.days >= 0) {
    // Race day itself and the days between milestones carry the numbers alone.
    if (input.days > 0 && input.countdown !== false) lines.push(`${MARK.countdown} T-${input.days} · ${input.raceName}`);
  } else {
    const q = quoteLine(quote);
    if (q) lines.push(q);
  }
  lines.push(CREDIT);
  return lines.join('\n');
}

// Replace our previous block with the new one, or append it. Every other line
// comes back byte for byte.
export function withRoadBlock(description: string, block: string, previous: string | null): string {
  const lines = description ? description.split('\n') : [];
  const prev = previous ? previous.split('\n') : [];
  let at = -1;
  if (prev.length) {
    for (let i = 0; i + prev.length <= lines.length; i += 1) {
      if (prev.every((l, k) => lines[i + k] === l)) { at = i; break; }
    }
  }
  const blockLines = block.split('\n');
  // One blank line between ours and the text above it (his, or another app's).
  // Also mends blocks written glued on before; the next refresh finds it blank.
  const head = at >= 0 ? lines.slice(0, at) : lines;
  const tail = at >= 0 ? lines.slice(at + prev.length) : [];
  const gap = head.length && head[head.length - 1].trim() !== '' ? [''] : [];
  const build = (ours: string[]) => [...head, ...(ours.length ? gap : []), ...ours, ...tail].join('\n');
  let text = build(blockLines);
  if (text.length <= MAX_DESCRIPTION) return text;
  // Over the limit: shorten our own block, never his text.
  let trimmed = blockLines;
  while (trimmed.length > 1 && trimmed.join('\n').length > MAX_BLOCK) trimmed = trimmed.slice(0, -1);
  text = build(trimmed);
  if (text.length <= MAX_DESCRIPTION) return text;
  return build(trimmed.slice(0, -1));
}

// Four kinds, each counted only against its own: a ride never makes a run
// streak and a walk never counts towards a race. Every other sport is left alone.
export const SPORTS = {
  run: ['Run', 'VirtualRun', 'TrailRun'],
  ride: ['Ride', 'VirtualRide', 'EBikeRide', 'GravelRide', 'MountainBikeRide', 'EMountainBikeRide'],
  walk: ['Walk', 'Hike'],
  swim: ['Swim'],
} as const;
export type Kind = keyof typeof SPORTS;
// His switches. A switch he has never touched is on.
type Switch = 'run' | 'ride' | 'walk' | 'swim' | 'quotes' | 'countdown' | 'moment_names' | 'goal_line' | 'weather' | 'aqi' | 'splits';
export type QuoteKind = 'grit' | 'calm';
// smart_names is off until he turns it on: it renames every activity that still has Strava's own name.
// multisport (bricks, duathlon sessions) and gear are off until he turns them on, the same way.
export type Prefs = Partial<Record<Switch, boolean>> & { quote_kind?: 'any' | QuoteKind; smart_names?: boolean; multisport?: boolean; gear?: boolean };
export const isOn = (p: Prefs | null | undefined, k: Switch) => p?.[k] !== false;

// The kind of quote a runner picked, read from the words of the quote itself.
const GRIT = /\b(pain|hard|harder|strong|strength|effort|fight|endur\w*|courage|suffer\w*|tough|persever\w*|struggle|quit|never give|fail\w*|obstacle|discipline)\b/i;
const CALM = /\b(patien\w*|peace\w*|quiet|still|calm|breath\w*|slow\w*|rest|gentle|simple|simplicity|present|moment)\b/i;
export function quoteKind(q: { t: string; c?: string }): QuoteKind | null {
  if (q.c === 'goggins' || q.c === 'mavericks' || GRIT.test(q.t)) return 'grit';
  return CALM.test(q.t) ? 'calm' : null;
}
// That kind only, or the whole bank when he picked none.
export function quotesFor<Q extends { t: string; k?: QuoteKind | null }>(bank: Q[], kind?: string): Q[] {
  if (kind !== 'grit' && kind !== 'calm') return bank;
  const pool = bank.filter((q) => q.k === kind);
  return pool.length ? pool : bank;
}

export function kindOf(a: Pick<Activity, 'sport_type' | 'type'>): Kind | null {
  const t = a.sport_type ?? a.type ?? '';
  return (Object.keys(SPORTS) as Kind[]).find((k) => (SPORTS[k] as readonly string[]).includes(t)) ?? null;
}
export const isRun = (a: Activity) => kindOf(a) === 'run';

// A ride: what happened this month, the climbing with it, and how long the
// riding has gone on. One short quote when nothing else is worth a line.
export function rideBlock(input: { moment: string | null; month: string; streak: string | null; goal?: string | null; weather?: string | null }, quote: Quote | null): string {
  const lines: string[] = [];
  if (input.moment) lines.push(`${MARK.moment} ${input.moment}`);
  lines.push(`${MARK.ride} ${input.month}`);
  lines.push(...weatherLines(input.weather));
  lines.push(...goalLine(input.goal));
  if (input.streak) lines.push(`${MARK.streak} ${input.streak}`);
  if (!input.moment) { const q = quoteLine(quote); if (q) lines.push(q); }
  lines.push(CREDIT);
  return lines.join('\n');
}

// A walk or a swim: plain and quiet. Its place in the week and the month, and a quote when there is no moment.
export function walkBlock(input: { week: string; streak: string | null; goal?: string | null; moment?: string | null; weather?: string | null }, mark: 'walk' | 'swim' = 'walk', quote: Quote | null = null): string {
  return [input.moment ? `${MARK.moment} ${input.moment}` : null, `${MARK[mark]} ${[input.week, input.streak].filter(Boolean).join(' · ')}`, ...weatherLines(input.weather), ...goalLine(input.goal), input.moment ? null : quoteLine(quote), CREDIT]
    .filter(Boolean).join('\n');
}

// The parts of a run from its own kilometre splits: "6K @ 7:32 → 2K @ 6:05 → 350 m @ 8:40".
// Only when the shape is clear: four full kilometres or more, a gap of 20 s/km or more
// between the two paces, two or three parts, and no part of a single kilometre in the
// middle (one hilly or slow km is not a workout). Grade-adjusted pace sorts the parts
// when Strava has it, so a climb is not taken for an easy stretch; the paces shown are
// the ones the watch showed.
type Split = { distance?: number; moving_time?: number; average_grade_adjusted_speed?: number };
const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`.replace(/:60$/, ':59');
export function splitsLine(raw: unknown): string | null {
  const all = (Array.isArray(raw) ? raw as Split[] : []).filter((x) => Number(x?.distance) > 0 && Number(x?.moving_time) > 0);
  const full = all.filter((x) => Number(x.distance) >= 950);
  if (full.length < 4) return null;
  const sort = (x: Split) => (Number(x.average_grade_adjusted_speed) > 0 ? 1000 / Number(x.average_grade_adjusted_speed) : Number(x.moving_time) / (Number(x.distance) / 1000));
  const sorted = full.map(sort).sort((a, b) => a - b);
  let cut = 0, jump = 0;
  for (let i = 1; i < sorted.length; i++) if (sorted[i] - sorted[i - 1] > jump) { jump = sorted[i] - sorted[i - 1]; cut = (sorted[i] + sorted[i - 1]) / 2; }
  if (jump < 20) return null;
  const parts: Array<{ fast: boolean; d: number; t: number; n: number }> = [];
  for (const x of full) {
    const fast = sort(x) < cut, last = parts[parts.length - 1];
    if (last && last.fast === fast) { last.d += Number(x.distance); last.t += Number(x.moving_time); last.n += 1; }
    else parts.push({ fast, d: Number(x.distance), t: Number(x.moving_time), n: 1 });
  }
  // Two parts of 2 km each at least; with three, the middle one. A slow last km alone is not a part.
  if (parts.length < 2 || parts.length > 3 || (parts.length === 2 ? parts.some((p) => p.n < 2) : parts[1].n < 2)) return null;
  // The part-kilometre at the end: its own part when 30 s/km apart, else part of the last one.
  const tail = all[all.length - 1];
  if (tail && Number(tail.distance) < 950 && Number(tail.distance) >= 200) {
    const last = parts[parts.length - 1], tp = Number(tail.moving_time) / (Number(tail.distance) / 1000);
    if (Math.abs(tp - last.t / (last.d / 1000)) >= 30) parts.push({ fast: false, d: Number(tail.distance), t: Number(tail.moving_time), n: 0 });
    else { last.d += Number(tail.distance); last.t += Number(tail.moving_time); }
  }
  return parts.map((p) => `${p.d < 1000 ? `${Math.round(p.d / 10) * 10} m` : `${(p.d / 1000).toFixed(1).replace(/\.0$/, '')}K`} @ ${mmss(p.t / (p.d / 1000))}`).join(' → ');
}

export function toRow(userId: string, a: Activity) {
  return {
    user_id: userId,
    strava_activity_id: a.id,
    sport_type: a.sport_type ?? a.type ?? 'Workout',
    name: a.name,
    started_at: a.start_date,
    distance_m: Math.round((a.distance ?? 0) * 10) / 10,
    moving_time_s: a.moving_time ?? 0,
    splits: a.splits_metric ?? null,
    // The summary already carries the route shape, so keeping it costs no
    // extra request. The share card draws it.
    summary_polyline: a.map?.summary_polyline ?? null,
    elevation_m: a.total_elevation_gain != null ? Math.round(a.total_elevation_gain) : null,
    // Only the full activity carries its photo; a summary leaves the stored one alone.
    ...(a.photos?.primary?.urls?.['600'] ? { photo_url: a.photos.primary.urls['600'] } : {}),
  };
}

// His shoes and bikes as Strava counts them, from the athlete record. Strava's
// own distance, so the two never disagree.
export type Gear = { id: string; name: string; kind: 'shoe' | 'bike'; km: number; retired: boolean };
export function gearOf(athlete: any): Gear[] {
  const one = (g: any, kind: Gear['kind']): Gear | null => g?.id
    ? { id: String(g.id), name: String(g.name || g.nickname || (kind === 'shoe' ? 'Shoes' : 'Bike')).slice(0, 80), kind, km: Math.round(Number(g.distance || 0) / 100) / 10, retired: Boolean(g.retired) }
    : null;
  return [...(athlete?.shoes ?? []).map((g: any) => one(g, 'shoe')), ...(athlete?.bikes ?? []).map((g: any) => one(g, 'bike'))]
    .filter((g): g is Gear => g !== null).slice(0, 40);
}


// The sign-up round trip starts with nobody signed in, so it cannot leave a row
// keyed to a user. The state is signed instead, and carries when it was made
// and a value the browser chose and kept: a sign-up started by someone else,
// or one left lying around, is refused.
export const STATE_TTL_MS = 30 * 60 * 1000;
const enc = new TextEncoder();
async function hmac(secret: string, msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function signStateWith(secret: string, purpose: string, browser: string, now = Date.now()): Promise<string> {
  const body = `${purpose}.${now.toString(36)}.${browser}`;
  return `${body}.${await hmac(secret, body)}`;
}
export async function checkStateWith(secret: string, state: string, now = Date.now()): Promise<{ purpose: string; browser: string } | null> {
  const [purpose, at, browser, sig, extra] = state.split('.');
  if (!purpose || !at || !browser || !sig || extra !== undefined) return null;
  if ((await hmac(secret, `${purpose}.${at}.${browser}`)) !== sig) return null;
  const age = now - parseInt(at, 36);
  return age >= 0 && age <= STATE_TTL_MS ? { purpose, browser } : null;
}
