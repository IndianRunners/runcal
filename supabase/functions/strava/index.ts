// The Strava function: /connect, /callback and /sync, all inside the Supabase
// project. The client secret is a function secret; the service role key is the
// one Supabase injects. Vercel never sees either.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  authorizeUrl, exchangeCode, refreshTokens, pullActivities, isRun, toRow,
  canReadActivities, MIN_SYNC_GAP_MS, API_BASE,
} from './strava.ts';

// The service key, whichever shape this project hands out. Newer projects
// inject SUPABASE_SECRET_KEYS (a JSON dictionary of sb_secret_ keys) and leave
// the legacy SUPABASE_SERVICE_ROLE_KEY empty, which would otherwise make every
// database call here fail silently.
function serviceKey(): string {
  const legacy = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (legacy) return legacy;
  try {
    const dict = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') ?? '{}');
    const first = Object.values(dict).find((v) => typeof v === 'string' && v.length > 0);
    return (first as string) ?? '';
  } catch { return ''; }
}

const admin = () => createClient(
  Deno.env.get('SUPABASE_URL')!,
  serviceKey(),
  { auth: { persistSession: false } },
);

const SCOPE = 'read,activity:read_all';

// A phone or tablet gets the mobile authorize endpoint so the runner approves
// in the app. The site sends mobile=1 from its own detection (user agent, a
// coarse pointer and touch, and iPadOS reporting itself as a Mac); the user
// agent here is only the fallback for a direct navigation.
const MOBILE_UA = /Android|iPhone|iPod|iPad|Windows Phone|IEMobile|Opera Mini|Mobile/i;
// In-app browsers often swallow the app intent and leave the runner staring at
// nothing, so they skip the attempt and go straight to the web flow.
const IN_APP = /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|GSA\/|Twitter/i;
const onPhone = (req: Request, url: URL) => {
  if (url.searchParams.get('mobile') === '1') return true;
  return MOBILE_UA.test(req.headers.get('user-agent') ?? '');
};
const inApp = (req: Request) => IN_APP.test(req.headers.get('user-agent') ?? '');

// A visible handoff: try the app, and leave a plain link on the page that
// always works, for the browsers where the intent never fires.
const handoffPage = (mobileUrl: string, webUrl: string) => new Response(
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Opening Strava</title>
<body style="font:16px system-ui,sans-serif;margin:0;padding:32px 20px;color:#1c1c1c;background:#fdfaf6">
<h1 style="font-size:22px;margin:0 0 8px">Opening the Strava app</h1>
<p style="margin:0 0 18px;color:#5a5a5a">Approve RunCal in the Strava app and you will come straight back here.</p>
<p style="margin:0 0 24px"><a href="${webUrl}" style="display:inline-block;background:#f2531b;color:#fff;text-decoration:none;padding:14px 22px;border-radius:10px;font-weight:600">Continue in the browser instead</a></p>
<p style="margin:0;color:#8a8a8a;font-size:14px">If nothing happened, the app may not be installed, or this browser may be blocking it. The button above always works.</p>
<script>setTimeout(function(){ if (!document.hidden) { location.href = ${JSON.stringify(mobileUrl)}; } }, 900);</script>
</body>`,
  { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } },
);
const SECRET = () => Deno.env.get('STRAVA_CLIENT_SECRET') ?? '';

// The sign-up round trip starts with nobody signed in, so it cannot leave a row
// keyed to a user. The state is signed with the client secret instead: no
// storage, nothing to guess, and a tampered state is refused.
const enc = new TextEncoder();
async function hmac(msg: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', enc.encode(SECRET()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(msg));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
const signState = async (purpose: string) => {
  const nonce = crypto.randomUUID();
  return `${purpose}.${nonce}.${await hmac(`${purpose}.${nonce}`)}`;
};
async function checkState(state: string): Promise<string | null> {
  const [purpose, nonce, sig] = state.split('.');
  if (!purpose || !nonce || !sig) return null;
  return (await hmac(`${purpose}.${nonce}`)) === sig ? purpose : null;
}

const REDIRECT = () => Deno.env.get('STRAVA_REDIRECT_URI') ?? 'https://runcal.link/runs/?strava=connected';
const SITE = () => Deno.env.get('SITE_URL') ?? 'https://runcal.link';
// The site calls connect and sync from the browser, so those responses have to
// carry CORS headers. Only the two origins the site is served from are allowed,
// and the answer still depends on the caller's own token: CORS says who may
// read a response, never who may act.
const ALLOWED = ['https://runcal.link', 'https://www.runcal.link', 'http://localhost:3000'];

const cors = (req: Request): Record<string, string> => {
  const origin = req.headers.get('origin') ?? '';
  const headers: Record<string, string> = {
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'authorization, apikey, content-type, x-client-info',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
  if (ALLOWED.includes(origin)) headers['access-control-allow-origin'] = origin;
  return headers;
};

const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...cors(req) },
});

// The signed-in runner, from their own JWT. Never from a parameter.
async function runner(req: Request): Promise<{ id: string } | null> {
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.toLowerCase().startsWith('bearer ')) return null;
  const token = auth.slice(7).trim();
  if (!token) return null;
  // Ask the auth server who this token belongs to. A plain fetch rather than
  // the supabase client: the client's getUser() reads its own session, which a
  // server-side client never has, so it reports every caller as signed out.
  const base = (Deno.env.get('SUPABASE_URL') ?? '').replace(/\/$/, '');
  const res = await fetch(`${base}/auth/v1/user`, {
    headers: { authorization: `Bearer ${token}`, apikey: Deno.env.get('SUPABASE_ANON_KEY') ?? '' },
  });
  if (!res.ok) return null;
  const user = await res.json().catch(() => null);
  return user?.id ? { id: user.id as string } : null;
}

async function syncOne(userId: string): Promise<{ pulled: number; skipped?: string }> {
  const db = admin();
  const { data: conn } = await db.from('strava_connections').select('athlete_id, revoked, last_synced_at').eq('user_id', userId).maybeSingle();
  if (!conn || conn.revoked) return { pulled: 0, skipped: 'not connected' };
  if (conn.last_synced_at && Date.now() - Date.parse(conn.last_synced_at) < MIN_SYNC_GAP_MS) {
    return { pulled: 0, skipped: 'synced recently' };
  }
  const { data: tok } = await db.from('strava_tokens').select('access_token, refresh_token, expires_at').eq('user_id', userId).single();
  if (!tok) return { pulled: 0, skipped: 'no tokens' };

  let access = tok.access_token;
  if (Date.parse(tok.expires_at) - 60_000 < Date.now()) {
    const fresh = await refreshTokens(tok.refresh_token);
    access = fresh.access_token;
    await db.from('strava_tokens').upsert({
      user_id: userId, access_token: fresh.access_token, refresh_token: fresh.refresh_token,
      expires_at: new Date(fresh.expires_at * 1000).toISOString(), updated_at: new Date().toISOString(),
    });
  }

  const acts = await pullActivities(access);
  const rows = acts.filter(isRun).map((a) => toRow(userId, a));
  if (rows.length) await db.from('strava_activities').upsert(rows, { onConflict: 'user_id,strava_activity_id' });
  await db.from('strava_connections').update({ last_synced_at: new Date().toISOString() }).eq('user_id', userId);
  return { pulled: rows.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(req) });
  const url = new URL(req.url);
  const action = url.searchParams.get('action') ?? url.pathname.split('/').pop();

  // Strava first: the athlete id is the account. No email is asked for and none
  // is sent; the address is derived and the session is issued server side.
  // A plain navigation from the sign-in form, so go straight to Strava rather
  // than handing the browser a JSON body to parse.
  if (action === 'signup') {
    const state = await signState('signup');
    const redirect = `${SITE()}/runs/?strava=signup`;
    const web = authorizeUrl(redirect, state, SCOPE, false);
    if (!onPhone(req, url) || inApp(req)) return Response.redirect(web, 302);
    return handoffPage(authorizeUrl(redirect, state, SCOPE, true), web);
  }

  if (action === 'signup_callback') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state') ?? '';
    if (!code) return json(req, { error: 'missing code' }, 400);
    if ((await checkState(state)) !== 'signup') return json(req, { error: 'bad state' }, 400);

    const t = await exchangeCode(code);
    if (!canReadActivities(t)) return json(req, { error: 'activity:read was not granted' }, 400);

    const db = admin();
    const athleteId = t.athlete_id ?? 0;
    if (!athleteId) return json(req, { error: 'no athlete on the token' }, 400);
    const email = `athlete-${athleteId}@strava.runcal.link`;

    // Match the athlete first, so a runner who connected Strava from an email
    // account keeps that account instead of gaining a second one.
    let userId: string | null = null;
    const { data: existing } = await db.from('strava_connections').select('user_id').eq('athlete_id', athleteId).maybeSingle();
    if (existing?.user_id) userId = existing.user_id;

    if (!userId) {
      const { data: made } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { strava_athlete_id: athleteId } });
      if (made?.user?.id) userId = made.user.id;
      else {
        const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 200 });
        userId = list?.users?.find((u) => u.email === email)?.id ?? null;
      }
    }
    if (!userId) return json(req, { error: 'could not create the account' }, 500);

    const name = (t.athlete_name ?? '').trim();
    const city = (t.athlete_city ?? '').trim();
    await db.from('profiles').upsert({
      user_id: userId,
      display_name: name.length >= 2 ? name.slice(0, 40) : 'Runner',
      city: city.length >= 2 ? city.slice(0, 40) : 'India',
    }, { onConflict: 'user_id', ignoreDuplicates: true });

    await db.from('strava_connections').upsert({ user_id: userId, athlete_id: athleteId, scope: t.scope, revoked: false });
    await db.from('strava_tokens').upsert({
      user_id: userId, access_token: t.access_token, refresh_token: t.refresh_token,
      expires_at: new Date(t.expires_at * 1000).toISOString(), updated_at: new Date().toISOString(),
    });

    try { await syncOne(userId); } catch { /* the six-hourly pull catches up */ }

    // Sign the runner in as whoever owns this athlete, which is not always the
    // derived address: an athlete already linked to an email account must come
    // back as that account, not as a second one created by the link.
    const { data: who } = await db.auth.admin.getUserById(userId);
    const loginEmail = who?.user?.email ?? email;
    const { data: link } = await db.auth.admin.generateLink({ type: 'magiclink', email: loginEmail });
    const token = link?.properties?.hashed_token;
    if (!token) return json(req, { error: 'could not start the session' }, 500);
    return Response.redirect(`${SITE()}/runs/?strava=signed&t=${token}`, 302);
  }

  if (action === 'connect') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    const state = crypto.randomUUID();
    await admin().from('strava_oauth_states').insert({ state, user_id: me.id });
    const web = authorizeUrl(REDIRECT(), state, SCOPE, false);
    const mobile = onPhone(req, url) && !inApp(req);
    return json(req, { url: mobile ? authorizeUrl(REDIRECT(), state, SCOPE, true) : web, web, mobile });
  }

  if (action === 'callback') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state) return json(req, { error: 'missing code or state' }, 400);
    const db = admin();
    const { data: row } = await db.from('strava_oauth_states').select('user_id').eq('state', state).maybeSingle();
    if (!row) return json(req, { error: 'unknown state' }, 400);
    await db.from('strava_oauth_states').delete().eq('state', state);

    const t = await exchangeCode(code);
    if (!canReadActivities(t)) return json(req, { error: 'activity:read was not granted' }, 400);
    const me = await db.from('profiles').select('user_id').eq('user_id', row.user_id).maybeSingle();
    if (!me) return json(req, { error: 'no profile' }, 400);
    await db.from('strava_connections').upsert({ user_id: row.user_id, athlete_id: t.athlete_id ?? 0, scope: t.scope, revoked: false });
    await db.from('strava_tokens').upsert({
      user_id: row.user_id, access_token: t.access_token, refresh_token: t.refresh_token,
      expires_at: new Date(t.expires_at * 1000).toISOString(), updated_at: new Date().toISOString(),
    });
    return Response.redirect(`${SITE()}/runs/?strava=connected`, 302);
  }

  // Disconnect clears this runner's own rows and nothing else, and tells Strava
  // to drop the grant so the app list on their side matches.
  if (action === 'disconnect') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    const db = admin();
    const { data: tok } = await db.from('strava_tokens').select('access_token').eq('user_id', me.id).maybeSingle();
    if (tok?.access_token) {
      try { await fetch(new URL('/oauth/deauthorize', API_BASE()), { method: 'POST', headers: { authorization: `Bearer ${tok.access_token}` } }); } catch { /* local rows still go */ }
    }
    await db.from('strava_activities').delete().eq('user_id', me.id);
    await db.from('strava_tokens').delete().eq('user_id', me.id);
    await db.from('strava_connections').delete().eq('user_id', me.id);
    return json(req, { disconnected: true });
  }

  if (action === 'sync') {
    const me = await runner(req);
    if (!me) return json(req, { error: 'sign in first' }, 401);
    try {
      return json(req, await syncOne(me.id));
    } catch (e) {
      return json(req, { error: String((e as Error).message ?? e) }, 429);
    }
  }

  return json(req, { error: 'unknown action' }, 404);
});
