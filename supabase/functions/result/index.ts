// GET /result/?site=mysamay|timekeeper&event=…&bib=…(&year=…): one published result as JSON, for the race receipt.
// It reads nothing of RunCal's and stores nothing. Deployed by hand: supabase functions deploy result --no-verify-jwt
// shortcut: no rate limit, add one if the timing sites or the function quota ever feel it.
import { lookUp } from './sites.js';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' } });

Deno.serve(async (req) => {
  if (req.method !== 'GET') return json({ error: 'method' }, 405);
  try {
    return json({ result: await lookUp(new URL(req.url).searchParams, (url: string, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(12000) })) });
  } catch {
    return json({ error: 'unreachable' }, 502);
  }
});
