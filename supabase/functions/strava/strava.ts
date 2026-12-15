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
  // The summary already carries the route shape; we keep it so the browser can
  // draw the run without another request.
  map?: { summary_polyline?: string | null };
};

// One page, newest first. One read against the limit.
export async function pullActivities(accessToken: string, perPage = 30): Promise<Activity[]> {
  const u = new URL('/api/v3/athlete/activities', API_BASE());
  u.searchParams.set('per_page', String(perPage));
  u.searchParams.set('page', '1');
  const res = await fetch(u, { headers: { authorization: `Bearer ${accessToken}` } });
  if (res.status === 429) throw new Error('strava rate limit reached, try again in 15 minutes');
  if (!res.ok) throw new Error(`activity pull failed: ${res.status}`);
  return await res.json();
}

export const isRun = (a: Activity) => ['Run', 'VirtualRun', 'TrailRun'].includes(a.sport_type ?? a.type ?? '');

export function toRow(userId: string, a: Activity) {
  return {
    user_id: userId,
    strava_activity_id: a.id,
    sport_type: a.sport_type ?? a.type ?? 'Run',
    name: a.name,
    started_at: a.start_date,
    distance_m: Math.round((a.distance ?? 0) * 10) / 10,
    moving_time_s: a.moving_time ?? 0,
    splits: a.splits_metric ?? null,
    // The summary already carries the route shape, so keeping it costs no
    // extra request. The share card draws it.
    summary_polyline: a.map?.summary_polyline ?? null,
  };
}

// Weeks in a row with at least one run, counting back from this week. A week
// that has not started yet is not a broken streak, so an empty current week
// looks back one further before deciding.
export function unbrokenWeeks(dates: string[], now = Date.now()): number {
  const weekOf = (ms: number) => Math.floor((ms + 3 * 86400000) / (7 * 86400000));
  const weeks = new Set(dates.map((d) => weekOf(Date.parse(d))).filter((n) => Number.isFinite(n)));
  let w = weekOf(now);
  if (!weeks.has(w)) w -= 1;
  let n = 0;
  while (weeks.has(w)) { n += 1; w -= 1; }
  return n;
}
