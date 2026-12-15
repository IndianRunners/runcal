// Runs against a stub, so the whole Strava path is testable before the real
// client id and secret exist.   deno test supabase/functions/strava/
import { assertEquals, assertRejects, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  authorizeUrl, exchangeCode, refreshTokens, pullActivities, grantedScopes,
  canReadActivities, isRun, toRow, withRoadLine,
} from './strava.ts';

const realFetch = globalThis.fetch;
function stub(handler: (u: URL, init?: RequestInit) => Response) {
  globalThis.fetch = ((input: string | URL | Request, init?: RequestInit) => {
    const u = new URL(typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url);
    return Promise.resolve(handler(u, init));
  }) as typeof fetch;
}
const restore = () => { globalThis.fetch = realFetch; };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

Deno.env.set('STRAVA_CLIENT_ID', 'test-client');
Deno.env.set('STRAVA_CLIENT_SECRET', 'test-secret');

Deno.test('the authorize URL carries the callback and the scope', () => {
  const url = new URL(authorizeUrl('https://runcal.link/api/strava', 'state-1'));
  assertEquals(url.pathname, '/oauth/authorize');
  assertEquals(url.searchParams.get('client_id'), 'test-client');
  assertEquals(url.searchParams.get('redirect_uri'), 'https://runcal.link/api/strava');
  assertEquals(url.searchParams.get('scope'), 'read,activity:read');
  assertEquals(url.searchParams.get('state'), 'state-1');
});

Deno.test('the code exchange sends the code and the secret, and never the code in a URL', async () => {
  let seen: { url: URL; init?: RequestInit } | null = null;
  stub((url, init) => { seen = { url, init }; return json({ access_token: 'a1', refresh_token: 'r1', expires_at: 1234, scope: 'read,activity:read' }); });
  const t = await exchangeCode('the-code');
  restore();
  assertEquals(seen!.url.pathname, '/oauth/token');
  assertEquals(seen!.url.search, '');
  const body = JSON.parse(String(seen!.init?.body));
  assertEquals(body.grant_type, 'authorization_code');
  assertEquals(body.code, 'the-code');
  assertEquals(body.client_secret, 'test-secret');
  assertEquals(t.access_token, 'a1');
});

Deno.test('a refresh uses the refresh token grant', async () => {
  let body: Record<string, unknown> = {};
  stub((_u, init) => { body = JSON.parse(String(init?.body)); return json({ access_token: 'a2', refresh_token: 'r2', expires_at: 9999 }); });
  const t = await refreshTokens('r1');
  restore();
  assertEquals(body.grant_type, 'refresh_token');
  assertEquals(body.refresh_token, 'r1');
  assertEquals(t.refresh_token, 'r2');
});

Deno.test('the pull asks for one page with the bearer token', async () => {
  let seen: { url: URL; init?: RequestInit } | null = null;
  stub((url, init) => { seen = { url, init }; return json([{ id: 1, name: 'Morning run', sport_type: 'Run', start_date: '2026-11-08T00:30:00Z', distance: 21100, moving_time: 6900 }]); });
  const acts = await pullActivities('a1');
  restore();
  assertEquals(seen!.url.pathname, '/api/v3/athlete/activities');
  assertEquals(seen!.url.searchParams.get('per_page'), '30');
  assertEquals(seen!.url.searchParams.get('page'), '1');
  assertEquals((seen!.init?.headers as Record<string, string>).authorization, 'Bearer a1');
  assertEquals(acts.length, 1);
});

Deno.test('a rate limit is reported as one, not as a crash', async () => {
  stub(() => json({ message: 'Rate Limit Exceeded' }, 429));
  await assertRejects(() => pullActivities('a1'), Error, 'rate limit');
  restore();
});

Deno.test('scopes are read from what was granted', async () => {
  assertEquals(grantedScopes({ access_token: 'a', refresh_token: 'r', expires_at: 1, scope: 'read,activity:read_all' }), ['read', 'activity:read_all']);
  assertEquals(canReadActivities({ access_token: 'a', refresh_token: 'r', expires_at: 1, scope: 'read' }), false);
  assertEquals(canReadActivities({ access_token: 'a', refresh_token: 'r', expires_at: 1, scope: 'read,activity:read' }), true);
});

Deno.test('only runs count, and they land in the shape the table wants', () => {
  const run = { id: 7, name: 'Half', sport_type: 'Run', start_date: '2026-11-08T00:30:00Z', distance: 21100.4, moving_time: 6900 };
  assertEquals(isRun(run), true);
  assertEquals(isRun({ ...run, sport_type: 'Ride' }), false);
  const row = toRow('user-1', run);
  assertEquals(row.user_id, 'user-1');
  assertEquals(row.strava_activity_id, 7);
  assertEquals(row.distance_m, 21100.4);
  assertEquals(row.moving_time_s, 6900);
});

Deno.test('a failed exchange says so instead of storing an empty token', async () => {
  stub(() => json({ message: 'bad code' }, 400));
  await assertRejects(() => exchangeCode('nope'), Error, 'token exchange failed');
  restore();
});

Deno.test('the countdown line is appended, never rewritten', () => {
  const line = 'RunCal · 32 days to Tata Mumbai Marathon';
  assertEquals(withRoadLine('', line), line);
  assertEquals(withRoadLine('Easy 5k with the club.\nFelt good.', line), `Easy 5k with the club.\nFelt good.\n${line}`);
});

Deno.test('the same line twice changes nothing', () => {
  const line = 'RunCal · 32 days to Tata Mumbai Marathon';
  assertEquals(withRoadLine(`Morning run.\n${line}`, line), null);
});

Deno.test('only our own line is refreshed, and it stays where it was', () => {
  const old = 'RunCal · 40 days to Tata Mumbai Marathon';
  const fresh = 'RunCal · 32 days to Tata Mumbai Marathon';
  assertEquals(withRoadLine(`Morning run.\n${old}\nCool down after.`, fresh), `Morning run.\n${fresh}\nCool down after.`);
});

Deno.test('text that merely mentions RunCal is left alone', () => {
  const line = 'RunCal · 32 days to Tata Mumbai Marathon';
  assertEquals(withRoadLine('RunCal is a race calendar.', line), `RunCal is a race calendar.\n${line}`);
});
