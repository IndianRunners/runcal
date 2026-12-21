// COROS, beside the Strava function rather than inside it. Nothing here writes
// to a Strava table or changes a Strava route, so the Strava webhook, sync and
// stamp keep running exactly as they were.
//
// The self-service COROS path is OAuth 2.0 in front of the COROS MCP server:
//   authorize  https://mcpus.coros.com/oauth2/authorize
//   token      https://mcpus.coros.com/oauth2/token
//   revoke     https://mcpus.coros.com/oauth2/revoke
//   register   https://mcpus.coros.com/connect/register   (dynamic client registration)
//   mcp        https://mcp.coros.com/mcp                   (JSON-RPC tools/call)
// scopes: openid mcp.tools offline_access. PKCE S256, public client.
// Read from COROS's own discovery document, not from memory.
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const AUTH = 'https://mcpus.coros.com';
const MCP = 'https://mcp.coros.com/mcp';
const SCOPES = 'openid mcp.tools offline_access';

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

// The app's own OAuth client. Registered once through COROS's registration
// endpoint and kept in the database, because COROS issues it per app, not per
// user, and it must not be re-registered on every connect.
async function appClient(db: ReturnType<typeof admin>) {
  const { data } = await db.from('coros_app').select('client_id, client_secret, redirect_uri').maybeSingle();
  if (data?.client_id) return data;
  const redirect = `${Deno.env.get('SUPABASE_URL')}/functions/v1/coros?action=callback`;
  const res = await fetch(`${AUTH}/connect/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_name: 'RunCal',
      redirect_uris: [redirect],
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: SCOPES,
    }),
  });
  if (!res.ok) throw new Error(`coros registration failed: ${res.status} ${await res.text()}`);
  const got: any = await res.json();
  const row = { client_id: got.client_id, client_secret: got.client_secret ?? null, redirect_uri: redirect };
  await db.from('coros_app').upsert({ id: true, ...row });
  return row;
}

const b64url = (buf: Uint8Array) =>
  btoa(String.fromCharCode(...buf)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function pkce() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const verifier = b64url(bytes);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return { verifier, challenge: b64url(new Uint8Array(digest)) };
}

// One MCP call. The server speaks JSON-RPC over HTTP; the token goes in the
// Authorization header, and each request carries its own id.
async function mcp(accessToken: string, method: string, params: unknown, id = 1) {
  const res = await fetch(MCP, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${accessToken}`,
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    },
    body: JSON.stringify({ jsonrpc: '2.0', id, method, params }),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`mcp ${method} failed: ${res.status} ${text.slice(0, 200)}`);
  // A streamable-http server may answer as SSE; the last data line is the reply.
  const line = text.trim().startsWith('{') ? text : text.split('\n').filter((l) => l.startsWith('data:')).pop()?.slice(5) ?? '{}';
  const body: any = JSON.parse(line);
  if (body.error) throw new Error(`mcp ${method}: ${body.error.message ?? 'error'}`);
  return body.result;
}

async function callTool(accessToken: string, name: string, args: Record<string, unknown>) {
  await mcp(accessToken, 'initialize', {
    protocolVersion: '2025-06-18',
    capabilities: {},
    clientInfo: { name: 'RunCal', version: '1.0.0' },
  }, 1).catch(() => null);
  return await mcp(accessToken, 'tools/call', { name, arguments: args }, 2);
}

// The MCP tool answers in prose with a small table. The record lines are what we
// keep: the date, distance, duration and pace of each activity, plus the labelId
// that later calls use. Anything the tool does not return stays null rather than
// being guessed.
export function parseRecords(result: any): Array<{ label_id: string; sport_code: number | null; sport_type: string | null; name: string | null; started_at: string | null; distance_m: number | null; moving_time_s: number | null; avg_pace_s_per_km: number | null; elevation_m: number | null; avg_heart_rate: number | null }> {
  const text = String(result?.content?.map?.((c: any) => c?.text ?? '').join('\n') ?? '');
  const out: any[] = [];
  const blocks = text.split(/\n(?=\d+\.\s)/);
  for (const b of blocks) {
    const id = b.match(/Sport\((\d+)\)/);
    if (!id) continue;
    const date = b.match(/(\d{4}-\d{2}-\d{2})/);
    const dist = b.match(/Distance:\s*([\d.]+)\s*km/i);
    const dur = b.match(/Duration:\s*(\d+):(\d+):(\d+)/);
    const pace = b.match(/Pace:\s*(\d+):(\d+)\s*\/km/i);
    out.push({
      label_id: id[1],
      // COROS sends a numeric sport code. Their public docs do not publish the
      // code list, so the code is kept as it came and sport_type stays null
      // rather than being guessed from it.
      sport_code: Number(id[1]),
      sport_type: null,
      // The documented record and summary responses carry no activity name.
      name: null,
      started_at: date ? `${date[1]}T00:00:00Z` : null,
      distance_m: dist ? Math.round(parseFloat(dist[1]) * 1000 * 10) / 10 : null,
      moving_time_s: dur ? Number(dur[1]) * 3600 + Number(dur[2]) * 60 + Number(dur[3]) : null,
      avg_pace_s_per_km: pace ? Number(pace[1]) * 60 + Number(pace[2]) : null,
      elevation_m: null,
      avg_heart_rate: null,
    });
  }
  return out;
}

async function tokensFor(db: ReturnType<typeof admin>, userId: string) {
  const { data } = await db.from('coros_tokens').select('access_token, refresh_token, expires_at').eq('user_id', userId).maybeSingle();
  if (!data) return null;
  if (!data.expires_at || Date.parse(data.expires_at) > Date.now() + 60_000) return data.access_token as string;
  if (!data.refresh_token) return null;
  const app = await appClient(db);
  const res = await fetch(`${AUTH}/oauth2/token`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: data.refresh_token,
      client_id: app.client_id,
    }),
  });
  if (!res.ok) return null;
  const got: any = await res.json();
  await db.from('coros_tokens').update({
    access_token: got.access_token,
    refresh_token: got.refresh_token ?? data.refresh_token,
    expires_at: got.expires_in ? new Date(Date.now() + got.expires_in * 1000).toISOString() : null,
  }).eq('user_id', userId);
  return got.access_token as string;
}

async function me(req: Request) {
  const auth = req.headers.get('authorization') ?? '';
  if (!auth.startsWith('Bearer ')) return null;
  const db = admin();
  const { data } = await db.auth.getUser(auth.slice(7));
  return data?.user?.id ?? null;
}

const ymd = (d: Date) => d.toISOString().slice(0, 10).replace(/-/g, '');

// The subject of an OIDC id token. It comes straight from the token endpoint
// over TLS, so it is read, not verified: there is no third party in the middle.
function subOf(idToken: string | undefined): string | null {
  try {
    const part = String(idToken).split('.')[1];
    const json = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/')));
    return typeof json?.sub === 'string' ? json.sub : null;
  } catch { return null; }
}

async function syncOne(userId: string) {
  const db = admin();
  const access = await tokensFor(db, userId);
  if (!access) return { pulled: 0, skipped: 'no tokens' };
  // The MCP tool defaults to the last seven days; ask for a wider window so a
  // runner who has not opened the app in a month still gets their runs.
  const end = new Date();
  const start = new Date(Date.now() - 30 * 86400000);
  const result = await callTool(access, 'querySportRecords', { startDate: ymd(start), endDate: ymd(end), limit: 200 });
  const records = parseRecords(result);

  // The list call gives distance, duration, pace and a sport code; the summary
  // call is where elevation and heart rate live. Only the newest few are asked
  // for in full, so a long history does not cost one request per activity on
  // every sync.
  const newest = records.slice(0, 20);
  for (const r of newest) {
    try {
      const sum = await callTool(access, 'queryActivitySummary', { labelId: r.label_id, sportType: r.sport_code });
      const text = String(sum?.content?.map?.((c: any) => c?.text ?? '').join('\n') ?? '');
      const elev = text.match(/Elevation[:\s]+([\d.]+)\s*m/i);
      const hr = text.match(/Heart Rate[:\s]+([\d.]+)\s*bpm/i);
      if (elev) r.elevation_m = Math.round(parseFloat(elev[1]));
      if (hr) r.avg_heart_rate = Math.round(parseFloat(hr[1]));
    } catch { /* a summary that fails leaves the row as the list had it */ }
  }

  const rows = records.map((r) => ({ user_id: userId, ...r }));
  if (rows.length) await db.from('coros_activities').upsert(rows, { onConflict: 'user_id,label_id' });
  await db.from('coros_connections').update({ last_synced_at: new Date().toISOString() }).eq('user_id', userId);
  return { pulled: rows.length };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const url = new URL(req.url);
  const action = url.searchParams.get('action') ?? 'connect';
  const db = admin();

  // Off until proven: the flag is checked before anything else happens.
  const { data: flag } = await db.from('feature_flags').select('enabled').eq('name', 'coros').maybeSingle();
  if (!flag?.enabled) return json({ error: 'COROS is not switched on yet' }, 404);

  try {
    if (action === 'connect') {
      // mode=signin is the COROS-first door: a runner with no Strava account at
      // all. It is behind its own flag, so nothing about it shows until it is
      // proven and switched on.
      const mode = url.searchParams.get('mode') === 'signin' ? 'signin' : 'connect';
      if (mode === 'signin') {
        const { data: on } = await db.from('feature_flags').select('enabled').eq('name', 'coros_signin').maybeSingle();
        if (!on?.enabled) return json({ error: 'COROS sign-in is not switched on yet' }, 404);
      }
      const userId = mode === 'signin' ? null : await me(req);
      if (mode !== 'signin' && !userId) return json({ error: 'sign in first' }, 401);
      // His order: COROS alone, or COROS then Strava. Never Strava then COROS.
      // The switch decides the one case he has not answered: a runner who came in
      // through Strava later getting a COROS watch. Off keeps his order.
      if (userId) {
        const { data: after } = await db.from('feature_flags').select('enabled').eq('name', 'coros_after_strava').maybeSingle();
        if (!after?.enabled) {
          const { data: origin } = await db.from('account_origin').select('origin').eq('user_id', userId).maybeSingle();
          if (origin?.origin !== 'coros') {
            return json({ error: 'COROS comes before Strava. An account started with Strava cannot add COROS.' }, 403);
          }
        }
      }
      const app = await appClient(db);
      const { verifier, challenge } = await pkce();
      const state = crypto.randomUUID();
      // A sign-in finishes only in the browser that started it (see the page's nonce).
      const browser = mode === 'signin' ? (url.searchParams.get('nonce') ?? '').replace(/[^a-z0-9-]/gi, '').slice(0, 64) || null : null;
      if (mode === 'signin' && !browser) return json({ error: 'start again from Sign in' }, 400);
      await db.from('coros_oauth_states').insert({ state, user_id: userId, code_verifier: verifier, mode, browser });
      const u = new URL(`${AUTH}/oauth2/authorize`);
      u.searchParams.set('response_type', 'code');
      u.searchParams.set('client_id', app.client_id);
      u.searchParams.set('redirect_uri', app.redirect_uri);
      u.searchParams.set('scope', SCOPES);
      u.searchParams.set('state', state);
      u.searchParams.set('code_challenge', challenge);
      u.searchParams.set('code_challenge_method', 'S256');
      return json({ url: u.toString() });
    }

    if (action === 'callback') {
      const code = url.searchParams.get('code');
      const state = url.searchParams.get('state');
      if (!code || !state) return json({ error: 'missing code or state' }, 400);
      const { data: st } = await db.from('coros_oauth_states').select('user_id, code_verifier, mode, browser, created_at').eq('state', state).maybeSingle();
      if (!st || Date.parse(st.created_at) < Date.now() - 30 * 60000) return json({ error: 'this COROS link has expired, start again' }, 400);
      // A connect finishes only for the runner who started it. COROS sends the
      // browser here without a session, so the account page calls back with one;
      // a COROS link passed to someone else then cannot land on the sender.
      if (st.user_id) {
        const caller = await me(req);
        if (!caller) return Response.redirect(`https://runcal.link/account/#coros_code=${encodeURIComponent(code)}&coros_state=${encodeURIComponent(state)}`, 302);
        if (caller !== st.user_id) return json({ error: 'this COROS link was started by another runner' }, 403);
      }
      await db.from('coros_oauth_states').delete().eq('state', state);
      const app = await appClient(db);
      const res = await fetch(`${AUTH}/oauth2/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: app.redirect_uri,
          client_id: app.client_id,
          code_verifier: st.code_verifier,
        }),
      });
      if (!res.ok) return json({ error: `token exchange failed: ${res.status}` }, 400);
      const got: any = await res.json();

      // Which COROS account this is: the id token's subject, or nothing.
      const sub = subOf(got.id_token);
      if (!sub) return json({ error: 'COROS did not say which account this is' }, 502);
      // One COROS account, one RunCal account.
      const { data: holder } = await db.from('coros_connections').select('user_id').eq('coros_user_id', sub).maybeSingle();

      let userId = st.user_id as string | null;
      if (st.mode === 'signin') {
        userId = holder?.user_id ?? null;
        if (!userId) {
          // A runner with no Strava account still needs an account here. The
          // address is derived and never mailed: sign-in stays with COROS.
          const email = `coros-${sub.replace(/[^A-Za-z0-9]/g, '').slice(0, 40)}@users.runcal.link`;
          const { data: made } = await db.auth.admin.createUser({ email, email_confirm: true, app_metadata: { coros_sub: sub } });
          userId = made?.user?.id ?? null;
          if (!userId) {
            // The address exists: only an account this function made for this
            // COROS account may be handed over, never one that merely has the name.
            const { data: found } = await db.auth.admin.generateLink({ type: 'magiclink', email });
            if (found?.user?.app_metadata?.coros_sub === sub) userId = found.user.id;
          }
          if (!userId) return json({ error: 'could not start an account' }, 500);
          await db.from('account_origin').upsert({ user_id: userId, origin: 'coros' }, { onConflict: 'user_id' });
        }
      }
      if (!userId) return json({ error: 'unknown state' }, 400);
      if (holder && holder.user_id !== userId) return json({ error: 'that COROS account is linked to another RunCal account' }, 409);

      await db.from('coros_tokens').upsert({
        user_id: userId,
        access_token: got.access_token,
        refresh_token: got.refresh_token ?? null,
        expires_at: got.expires_in ? new Date(Date.now() + got.expires_in * 1000).toISOString() : null,
      });
      await db.from('coros_connections').upsert(
        { user_id: userId, coros_user_id: sub, scope: got.scope ?? SCOPES, revoked: false },
        { onConflict: 'user_id' },
      );
      const pulled = await syncOne(userId).catch(() => ({ pulled: 0 }));

      if (st.mode === 'signin') {
        const { data: who } = await db.auth.admin.getUserById(userId);
        const email = who?.user?.email;
        if (!email) return json({ error: 'could not start the session' }, 500);
        const { data: link } = await db.auth.admin.generateLink({ type: 'magiclink', email });
        const t = link?.properties?.hashed_token;
        if (!t) return json({ error: 'could not start the session' }, 500);
        // In the fragment, so the one-time token never reaches a server log; the
        // page checks n against the browser that started before using t.
        return Response.redirect(`https://runcal.link/runs/#coros=signed&t=${t}&n=${st.browser}`, 302);
      }
      return json({ connected: true, pulled: pulled.pulled ?? 0 });
    }

    if (action === 'delete_account') {
      const userId = await me(req);
      if (!userId) return json({ error: 'sign in first' }, 401);
      // Only an account that came in through COROS may be closed here. A Strava
      // account has its own delete path and its own data.
      const { data: origin } = await db.from('account_origin').select('origin').eq('user_id', userId).maybeSingle();
      if (origin?.origin !== 'coros') return json({ error: 'this account closes from its own settings' }, 400);
      const { data: t } = await db.from('coros_tokens').select('access_token').eq('user_id', userId).maybeSingle();
      if (t?.access_token) {
        const app = await appClient(db);
        await fetch(`${AUTH}/oauth2/revoke`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: t.access_token, client_id: app.client_id }),
        }).catch(() => null);
      }
      await db.from('coros_activities').delete().eq('user_id', userId);
      await db.from('coros_tokens').delete().eq('user_id', userId);
      await db.from('coros_connections').delete().eq('user_id', userId);
      await db.from('account_origin').delete().eq('user_id', userId);
      const { error } = await db.auth.admin.deleteUser(userId);
      if (error) return json({ error: `data deleted, account not: ${error.message}` }, 500);
      return json({ deleted: true });
    }

    if (action === 'sync') {
      const userId = await me(req);
      if (!userId) return json({ error: 'sign in first' }, 401);
      // About forty COROS calls each, against the app's shared allowance.
      const { data: c } = await db.from('coros_connections').select('last_synced_at').eq('user_id', userId).maybeSingle();
      if (c?.last_synced_at && Date.now() - Date.parse(c.last_synced_at) < 10 * 60000) return json({ pulled: 0, skipped: 'synced a moment ago' });
      return json(await syncOne(userId));
    }

    if (action === 'disconnect') {
      const userId = await me(req);
      if (!userId) return json({ error: 'sign in first' }, 401);
      const { data: t } = await db.from('coros_tokens').select('access_token').eq('user_id', userId).maybeSingle();
      if (t?.access_token) {
        const app = await appClient(db);
        await fetch(`${AUTH}/oauth2/revoke`, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({ token: t.access_token, client_id: app.client_id }),
        }).catch(() => null);
      }
      // Same clean-up as Strava's disconnect: the runner's data goes with them.
      await db.from('coros_activities').delete().eq('user_id', userId);
      await db.from('coros_tokens').delete().eq('user_id', userId);
      await db.from('coros_connections').delete().eq('user_id', userId);
      return json({ disconnected: true });
    }

    return json({ error: 'unknown action' }, 400);
  } catch (err) {
    console.error('coros', action, String(err));
    return json({ error: 'COROS could not finish that. Try again.' }, 500);
  }
});
