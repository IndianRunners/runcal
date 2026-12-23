// Garmin, beside the Strava and COROS functions rather than inside them.
// Nothing here writes to a Strava or COROS table, so both keep running as they
// were.
//
// Garmin's own docs, read from the Developer Portal on 19 Dec 2026:
//   authorize   GET    https://connect.garmin.com/oauth2Confirm   (OAuth 2.0 + PKCE S256)
//   token       POST   https://diauth.garmin.com/di-oauth2-service/oauth/token
//   user id     GET    https://apis.garmin.com/partner-gateway/rest/user/id
//   permissions GET    https://apis.garmin.com/partner-gateway/rest/user/permissions
//   delete      DELETE https://apis.garmin.com/partner-gateway/rest/user/registration
// The scope set is fixed by the app's own configuration, not asked for per
// request: PARTNER_WRITE PARTNER_READ CONNECT_READ CONNECT_WRITE.
//
// Activities arrive by push, not by pull: Garmin POSTs JSON to the URL set at
// https://apis.garmin.com/tools/endpoints (with &k=<GARMIN_PUSH_KEY> on the end,
// see the push action below), and the receiver must answer 200
// within thirty seconds or Garmin retries hourly for seven days.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const AUTHORIZE = 'https://connect.garmin.com/oauth2Confirm';
const TOKEN = 'https://diauth.garmin.com/di-oauth2-service/oauth/token';
const PARTNER = 'https://apis.garmin.com/partner-gateway/rest/user';

function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (legacy) return legacy;
  try {
    const dict = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    const first = Object.values(dict).find((v) => typeof v === 'string' && v.length > 0);
    return (first as string) ?? '';
  } catch { return ''; }
}
const admin = () => createClient(Deno.env.get('SUPABASE_URL')!, serviceKey(), { auth: { persistSession: false } });

const CORS = {
  'access-control-allow-origin': 'https://runcal.link',
  'access-control-allow-headers': 'authorization, content-type',
  'access-control-allow-methods': 'GET, POST, OPTIONS',
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'content-type': 'application/json' } });

const b64url = (buf: Uint8Array) =>
  btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function pkce() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const verifier = b64url(bytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: b64url(new Uint8Array(digest)) };
}

const clientId = () => Deno.env.get('GARMIN_CLIENT_ID') ?? '';
const clientSecret = () => Deno.env.get('GARMIN_CLIENT_SECRET') ?? '';
const redirectUri = () => `${Deno.env.get('SUPABASE_URL')}/functions/v1/garmin?action=callback`;

// Garmin's activity types are its own names; our pages speak Strava's, because
// every view and card was written against those.
const SPORT: Record<string, string> = {
  RUNNING: 'Run', TRAIL_RUNNING: 'TrailRun', TREADMILL_RUNNING: 'VirtualRun', INDOOR_RUNNING: 'VirtualRun',
  TRACK_RUNNING: 'Run', STREET_RUNNING: 'Run', ULTRA_RUNNING: 'TrailRun',
  CYCLING: 'Ride', ROAD_BIKING: 'Ride', MOUNTAIN_BIKING: 'Ride', GRAVEL_CYCLING: 'Ride',
  INDOOR_CYCLING: 'VirtualRide', BMX: 'Ride', CYCLOCROSS: 'Ride',
  WALKING: 'Walk', INDOOR_WALKING: 'Walk', CASUAL_WALKING: 'Walk', SPEED_WALKING: 'Walk',
  HIKING: 'Hike', SWIMMING: 'Swim', LAP_SWIMMING: 'Swim', OPEN_WATER_SWIMMING: 'Swim',
};
const sportOf = (t: unknown) => SPORT[String(t ?? '').toUpperCase()] ?? null;

async function tokenCall(form: Record<string, string>) {
  const res = await fetch(TOKEN, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: clientId(), ...(clientSecret() ? { client_secret: clientSecret() } : {}), ...form }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`garmin token ${res.status}: ${text.slice(0, 200)}`);
  return JSON.parse(text) as { access_token: string; refresh_token?: string; expires_in?: number; scope?: string };
}

async function whoAmI(accessToken: string): Promise<string | null> {
  const res = await fetch(`${PARTNER}/id`, { headers: { authorization: `Bearer ${accessToken}` } });
  if (!res.ok) return null;
  const body: any = await res.json().catch(() => null);
  return body?.userId ?? null;
}

// A live token for a connection, refreshed when it is close to expiring.
async function accessFor(db: ReturnType<typeof admin>, conn: any): Promise<string | null> {
  const soon = conn.token_expires_at ? Date.parse(conn.token_expires_at) - 60_000 : 0;
  if (conn.access_token && soon > Date.now()) return conn.access_token;
  if (!conn.refresh_token) return null;
  const got = await tokenCall({ grant_type: 'refresh_token', refresh_token: conn.refresh_token });
  const expires = got.expires_in ? new Date(Date.now() + got.expires_in * 1000).toISOString() : null;
  await db.from('garmin_connections').update({
    access_token: got.access_token, refresh_token: got.refresh_token ?? conn.refresh_token, token_expires_at: expires,
  }).eq('user_id', conn.user_id);
  return got.access_token;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  const action = url.searchParams.get('action') ?? '';
  const db = admin();
  // Off until proven, as COROS is: the flags are checked on the server too, not
  // only by the page, so nothing here runs while Garmin is switched off.
  const flag = async (name: string) =>
    (await db.from('feature_flags').select('enabled').eq('name', name).maybeSingle()).data?.enabled === true;
  if (!(await flag('garmin'))) return json({ error: 'Garmin is not switched on yet' }, 404);
  // The signed-in runner, from their own token. Never from a parameter.
  const caller = async () => {
    const auth = req.headers.get('authorization') ?? '';
    if (!auth.toLowerCase().startsWith('bearer ')) return null;
    const { data } = await db.auth.getUser(auth.slice(7).trim());
    return data?.user?.id ?? null;
  };

  try {
    // 1. The way in. mode=signin is for a runner with no account at all.
    if (action === 'connect') {
      const mode = url.searchParams.get('mode') === 'signin' ? 'signin' : 'account';
      let userId: string | null = null;
      if (mode === 'signin' && !(await flag('garmin_signin'))) return json({ error: 'Garmin sign-in is not switched on yet' }, 404);
      if (mode === 'account') {
        userId = await caller();
        if (!userId) return json({ error: 'sign in first' }, 401);
      }
      // A sign-in finishes only in the browser that started it (see the page's nonce).
      const browser = mode === 'signin' ? (url.searchParams.get('nonce') ?? '').replace(/[^a-z0-9-]/gi, '').slice(0, 64) || null : null;
      if (mode === 'signin' && !browser) return json({ error: 'start again from Sign in' }, 400);
      const { verifier, challenge } = await pkce();
      const state = crypto.randomUUID();
      await db.from('garmin_oauth_states').insert({ state, user_id: userId, mode, code_verifier: verifier, browser });
      const go = new URL(AUTHORIZE);
      go.searchParams.set('response_type', 'code');
      go.searchParams.set('client_id', clientId());
      go.searchParams.set('redirect_uri', redirectUri());
      go.searchParams.set('code_challenge', challenge);
      go.searchParams.set('code_challenge_method', 'S256');
      go.searchParams.set('state', state);
      return json({ url: go.toString(), mode });
    }

    // 2. Garmin sends the runner back here with a code.
    if (action === 'callback') {
      const state = url.searchParams.get('state') ?? '';
      const code = url.searchParams.get('code') ?? '';
      if (!state || !code) return json({ error: 'missing state or code' }, 400);
      const { data: row } = await db.from('garmin_oauth_states').select('state, user_id, mode, code_verifier, browser, created_at').eq('state', state).maybeSingle();
      if (!row || Date.parse(row.created_at) < Date.now() - 30 * 60000) return json({ error: 'this Garmin link has expired, start again' }, 400);
      // A connect finishes only for the runner who started it. Garmin sends the
      // browser here without a session, so the account page calls back with one;
      // a Garmin link passed to someone else then cannot land on the sender.
      if (row.user_id) {
        const who = await caller();
        if (!who) return new Response(null, { status: 302, headers: { ...CORS, location: `https://runcal.link/account/#garmin_code=${encodeURIComponent(code)}&garmin_state=${encodeURIComponent(state)}` } });
        if (who !== row.user_id) return json({ error: 'this Garmin link was started by another runner' }, 403);
      }
      await db.from('garmin_oauth_states').delete().eq('state', state);
      const got = await tokenCall({ grant_type: 'authorization_code', code, redirect_uri: redirectUri(), code_verifier: row.code_verifier });
      const garminUserId = await whoAmI(got.access_token);
      if (!garminUserId) return json({ error: 'garmin did not name the user' }, 502);

      // One Garmin account, one RunCal account.
      const { data: holder } = await db.from('garmin_connections').select('user_id').eq('garmin_user_id', garminUserId).maybeSingle();
      let userId = (row.user_id as string | null) ?? holder?.user_id ?? null;
      if (!userId) {
        // A runner with no account: the Garmin id is the only identity Garmin
        // gives us, so the account is built on it, the way Strava accounts are.
        const email = `garmin-${garminUserId}@garmin.runcal.link`;
        const created = await db.auth.admin.createUser({ email, email_confirm: true, app_metadata: { garmin_user_id: garminUserId } });
        userId = created.data?.user?.id ?? null;
        if (!userId) {
          // The address exists: only an account made here for this Garmin user.
          const { data: found } = await db.auth.admin.generateLink({ type: 'magiclink', email });
          if (String(found?.user?.app_metadata?.garmin_user_id ?? '') === String(garminUserId)) userId = found!.user!.id;
        }
        if (!userId) return json({ error: 'could not make an account for that Garmin user' }, 500);
      }
      if (holder && holder.user_id !== userId) return json({ error: 'that Garmin account is linked to another RunCal account' }, 409);

      const expires = got.expires_in ? new Date(Date.now() + got.expires_in * 1000).toISOString() : null;
      await db.from('garmin_connections').upsert({
        user_id: userId, garmin_user_id: garminUserId, access_token: got.access_token,
        refresh_token: got.refresh_token ?? null, token_expires_at: expires, scope: got.scope ?? null,
        revoked: false, connected_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

      if (row.mode === 'signin') {
        const { data: who } = await db.auth.admin.getUserById(userId);
        const { data: link } = who?.user?.email ? await db.auth.admin.generateLink({ type: 'magiclink', email: who.user.email }) : { data: null };
        const t = link?.properties?.hashed_token;
        if (!t) return json({ error: 'could not start the session' }, 500);
        // In the fragment, so the one-time token never reaches a server log; the
        // page checks n against the browser that started before using t.
        return new Response(null, { status: 302, headers: { ...CORS, location: `https://runcal.link/runs/#garmin=signed&t=${t}&n=${row.browser}` } });
      }
      return json({ connected: true });
    }

    // 3. A runner disconnecting. Garmin must be told, not just forgotten.
    if (action === 'disconnect') {
      const me = await caller();
      if (!me) return json({ error: 'sign in first' }, 401);
      const { data: conn } = await db.from('garmin_connections').select('*').eq('user_id', me).maybeSingle();
      if (conn) {
        const access = await accessFor(db, conn).catch(() => null);
        if (access) await fetch(`${PARTNER}/registration`, { method: 'DELETE', headers: { authorization: `Bearer ${access}` } }).catch(() => null);
        await db.from('garmin_activities').delete().eq('user_id', conn.user_id);
        await db.from('garmin_connections').delete().eq('user_id', conn.user_id);
      }
      return json({ ok: true });
    }

    // 4. The push. Garmin wants a 200 fast, so the rows go in and we answer.
    if (action === 'push' || (req.method === 'POST' && !action)) {
      // Anyone can POST here, so the push URL registered with Garmin carries a
      // secret: ...?action=push&k=<GARMIN_PUSH_KEY>. No key set, no pushes.
      const key = Deno.env.get('GARMIN_PUSH_KEY') ?? '';
      if (!key || url.searchParams.get('k') !== key) return json({ error: 'unknown sender' }, 401);
      const body: any = await req.json().catch(() => null);
      if (!body) return json({ ok: true });
      for (const key of ['activities', 'manuallyUpdatedActivities']) {
        for (const a of (body[key] ?? [])) {
          if (!a?.userId || !a?.summaryId) continue;
          // A failure answers 500: Garmin sends the push again only then.
          const { data: conn, error } = await db.from('garmin_connections').select('user_id, revoked').eq('garmin_user_id', String(a.userId)).maybeSingle();
          if (error) throw error;
          if (!conn || conn.revoked) continue;
          const { error: lost } = await db.from('garmin_activities').upsert({
            user_id: conn.user_id,
            activity_id: String(a.summaryId),
            sport_type: sportOf(a.activityType),
            name: null,
            started_at: a.startTimeInSeconds ? new Date(a.startTimeInSeconds * 1000).toISOString() : null,
            distance_m: a.distanceInMeters ?? null,
            moving_time_s: a.durationInSeconds ?? null,
            elevation_m: a.totalElevationGainInMeters ?? null,
            avg_heart_rate: a.averageHeartRateInBeatsPerMinute ?? null,
          }, { onConflict: 'user_id,activity_id' });
          if (lost) throw lost;
        }
      }
      for (const d of (body.deregistrations ?? [])) {
        if (!d?.userId) continue;
        const { data: conn } = await db.from('garmin_connections').select('user_id').eq('garmin_user_id', String(d.userId)).maybeSingle();
        if (!conn) continue;
        await db.from('garmin_activities').delete().eq('user_id', conn.user_id);
        await db.from('garmin_connections').update({ revoked: true, access_token: null, refresh_token: null }).eq('user_id', conn.user_id);
      }
      return json({ ok: true });
    }

    return json({ error: 'unknown action' }, 400);
  } catch (e) {
    console.error('garmin', action, String((e as Error)?.message ?? e));
    return json({ error: 'Garmin could not finish that. Try again.' }, 500);
  }
});
