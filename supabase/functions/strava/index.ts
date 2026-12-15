// The Strava function: /connect, /callback and /sync, all inside the Supabase
// project. The client secret is a function secret; the service role key is the
// one Supabase injects. Vercel never sees either.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import {
  authorizeUrl, exchangeCode, refreshTokens, pullActivities, isRun, toRow,
  canReadActivities, MIN_SYNC_GAP_MS,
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

const REDIRECT = () => Deno.env.get('STRAVA_REDIRECT_URI') ?? 'https://runcal.link/runs/?strava=connected';
const SITE = () => Deno.env.get('SITE_URL') ?? 'https://runcal.link';
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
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
  const url = new URL(req.url);
  const action = url.searchParams.get('action') ?? url.pathname.split('/').pop();

  if (action === 'connect') {
    const me = await runner(req);
    if (!me) return json({ error: 'sign in first' }, 401);
    const state = crypto.randomUUID();
    await admin().from('strava_oauth_states').insert({ state, user_id: me.id });
    return json({ url: authorizeUrl(REDIRECT(), state) });
  }

  if (action === 'callback') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state) return json({ error: 'missing code or state' }, 400);
    const db = admin();
    const { data: row } = await db.from('strava_oauth_states').select('user_id').eq('state', state).maybeSingle();
    if (!row) return json({ error: 'unknown state' }, 400);
    await db.from('strava_oauth_states').delete().eq('state', state);

    const t = await exchangeCode(code);
    if (!canReadActivities(t)) return json({ error: 'activity:read was not granted' }, 400);
    const me = await db.from('profiles').select('user_id').eq('user_id', row.user_id).maybeSingle();
    if (!me) return json({ error: 'no profile' }, 400);
    await db.from('strava_connections').upsert({ user_id: row.user_id, athlete_id: t.athlete_id ?? 0, scope: t.scope, revoked: false });
    await db.from('strava_tokens').upsert({
      user_id: row.user_id, access_token: t.access_token, refresh_token: t.refresh_token,
      expires_at: new Date(t.expires_at * 1000).toISOString(), updated_at: new Date().toISOString(),
    });
    return Response.redirect(`${SITE()}/runs/?strava=connected`, 302);
  }

  if (action === 'sync') {
    const me = await runner(req);
    if (!me) return json({ error: 'sign in first' }, 401);
    try {
      return json(await syncOne(me.id));
    } catch (e) {
      return json({ error: String((e as Error).message ?? e) }, 429);
    }
  }

  return json({ error: 'unknown action' }, 404);
});
