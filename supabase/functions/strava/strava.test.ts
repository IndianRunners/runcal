// Runs against a stub, so the whole Strava path is testable before the real
// client id and secret exist.   deno test supabase/functions/strava/
import quotesOpenBank from './quotes-open.json' with { type: 'json' };
import quotesBank from './quotes-core.json' with { type: 'json' };
import { assert, assertEquals, assertRejects, assertStringIncludes } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import {
  authorizeUrl, exchangeCode, refreshTokens, pullActivities, grantedScopes,
  canReadActivities, isRun, toRow, roadBlock, withRoadBlock, pickQuote, CREDIT, limiter,
} from './strava.ts';
import { distanceStat, streakStat, daysUnbroken, unbrokenWeeks, startOfMonth } from './stats.ts';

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


const QUOTES = [
  { t: 'First quote.', a: 'Author One' },
  { t: 'Second quote.', a: 'Author Two' },
  { t: 'Third quote.', a: 'Author Three' },
];


Deno.test('a quote is chosen once per activity and never re-rolls', () => {
  const first = pickQuote(QUOTES, 20720307682);
  for (let i = 0; i < 5; i += 1) assertEquals(pickQuote(QUOTES, 20720307682), first);
  assertEquals(pickQuote([], 1), null);
});

Deno.test('with a race the block carries the countdown and both stats', () => {
  const block = roadBlock({ days: 32, raceName: 'Tata Mumbai Marathon', distance: '4 runs of 10K this month', streak: '🔥 12-day streak' }, null);
  assertEquals(block, `🏃 4 runs of 10K this month \u00b7 🔥 12-day streak\n🗓️ T-32 · Tata Mumbai Marathon\n${CREDIT}`);
});

Deno.test('without a streak the race line simply drops it', () => {
  const block = roadBlock({ days: 32, raceName: 'Tata Mumbai Marathon', distance: '2 runs this month', streak: null }, null);
  assertEquals(block, `🏃 2 runs this month\n🗓️ T-32 · Tata Mumbai Marathon\n${CREDIT}`);
});

Deno.test('without a race the quote follows the numbers', () => {
  const block = roadBlock({ days: null, raceName: null, distance: '6 runs of 5K this month', streak: '🔥 3-week streak' }, QUOTES[0]);
  assertEquals(block, `🏃 6 runs of 5K this month \u00b7 🔥 3-week streak\n💬 \u201cFirst quote.\u201d \u2014 Author One\n${CREDIT}`);
});

Deno.test('no race and no quote leaves the numbers and the credit', () => {
  const block = roadBlock({ days: null, raceName: null, distance: '2 runs this month', streak: null }, null);
  assertEquals(block, `🏃 2 runs this month\n${CREDIT}`);
});

Deno.test('a day streak of 3 shows days, not weeks', () => {
  const now = Date.parse('2026-12-16T06:00:00Z');
  const d = (n: number) => new Date(now - n * 86400000).toISOString();
  assertEquals(streakStat([d(0), d(1), d(2)], now), '🔥 3-day streak');
  assertEquals(streakStat([d(0), d(1), d(2), d(3), d(4), d(5), d(6), d(7), d(8), d(9), d(10), d(11)], now), '🔥 12-day streak');
});

Deno.test('a 2 week streak with no day streak shows weeks', () => {
  const now = Date.parse('2026-12-16T06:00:00Z');
  const d = (n: number) => new Date(now - n * 86400000).toISOString();
  assertEquals(streakStat([d(2), d(9)], now), '🔥 2-week streak');
});

Deno.test('a one week streak shows neither', () => {
  const now = Date.parse('2026-12-16T06:00:00Z');
  const d = (n: number) => new Date(now - n * 86400000).toISOString();
  assertEquals(streakStat([d(2)], now), null);
  assertEquals(streakStat([], now), null);
});

Deno.test('a 12K run counts as one 10K run and not as two 5K runs', () => {
  assertEquals(distanceStat([12000]), '1 run of 10K this month');
  assertEquals(distanceStat([12000, 9000]), '1 run of 10K this month');
  assertEquals(distanceStat([9000, 6000]), '2 runs of 5K this month');
  assertEquals(distanceStat([4000, 3000]), '2 runs this month');
  assertEquals(distanceStat([]), '0 runs this month');
});

Deno.test('the distance window is the calendar month', () => {
  // 1 December 2026, 00:00 IST, is 30 November 18:30 UTC.
  const monthStart = Date.parse('2026-11-30T18:30:00Z');
  assertEquals(startOfMonth(Date.parse('2026-12-16T06:00:00Z')), monthStart);
  assertEquals(startOfMonth(Date.parse('2026-12-01T00:00:00Z')), monthStart);
  // The last half hour of November is not December.
  assertEquals(startOfMonth(Date.parse('2026-11-30T18:29:00Z')), Date.parse('2026-10-31T18:30:00Z'));
  const rows = [
    { started_at: '2026-11-30T18:29:00Z', distance_m: 10000 },
    { started_at: '2026-11-30T18:31:00Z', distance_m: 5000 },
  ];
  const distances = rows.filter((r) => Date.parse(r.started_at) >= monthStart).map((r) => r.distance_m);
  assertEquals(distanceStat(distances), '1 run of 5K this month');
});

Deno.test('days unbroken counts back from the most recent run day', () => {
  const now = Date.parse('2026-12-16T06:00:00Z');
  const d = (n: number) => new Date(now - n * 86400000).toISOString();
  assertEquals(daysUnbroken([d(0), d(1)], now), 2);
  assertEquals(daysUnbroken([d(1), d(2)], now), 2); // nothing today yet is not a break
  assertEquals(daysUnbroken([d(3), d(4)], now), 0); // a full missed day breaks it
  assertEquals(daysUnbroken([], now), 0);
});

Deno.test('weeks in a row are counted back from this week', () => {
  const now = Date.parse('2026-12-16T06:00:00Z');
  const w = (daysAgo: number) => new Date(now - daysAgo * 86400000).toISOString();
  assertEquals(unbrokenWeeks([w(1), w(8), w(15)], now), 3);
  assertEquals(unbrokenWeeks([w(8), w(15)], now), 2);
  assertEquals(unbrokenWeeks([w(1), w(15)], now), 1);
  assertEquals(unbrokenWeeks([], now), 0);
});

Deno.test('his own text is byte-identical before and after', () => {
  const his = 'Easy 5k with the club.\n\nFelt good, legs heavy on the last km.';
  const block = roadBlock({ days: 32, raceName: 'Tata Mumbai Marathon', distance: '4 runs of 10K this month', streak: '🔥 3-week streak' }, null);
  const once = withRoadBlock(his, block, null);
  assertEquals(once.startsWith(his), true);
  const next = roadBlock({ days: 31, raceName: 'Tata Mumbai Marathon', distance: '5 runs of 10K this month', streak: '🔥 3-week streak' }, null);
  const twice = withRoadBlock(once, next, block);
  assertEquals(twice.startsWith(his), true);
  assertEquals(twice.includes('T-31 · Tata Mumbai Marathon'), true);
  assertEquals(twice.includes('T-32 · Tata Mumbai Marathon'), false);
  assertEquals(twice.split(CREDIT).length - 1, 1, 'the credit line is never duplicated');
  assert(hasOurBlock('Easy run\n🏃 2 runs this month\n↳ RunCal.link'), 'blocks with the shorter credit are still ours');
});

Deno.test('the same activity renders the same line twice', () => {
  const numbers = { days: 32, raceName: 'Tata Mumbai Marathon', distance: '4 runs of 10K this month', streak: '🔥 12-day streak' };
  const quote = pickQuote(QUOTES, 20720307682);
  assertEquals(roadBlock(numbers, quote), roadBlock(numbers, quote));
  const once = withRoadBlock('Morning run.', roadBlock(numbers, quote), null);
  assertEquals(withRoadBlock(once, roadBlock(numbers, quote), roadBlock(numbers, quote)), once);
});

Deno.test('a block in the middle of his text is replaced where it stands', () => {
  const his = 'Warm up first.';
  const tail = 'Cool down after.';
  const block = roadBlock({ days: 5, raceName: 'Pune Half', distance: '2 runs this month', streak: null }, null);
  const once = withRoadBlock(`${his}\n${block}\n${tail}`, block, block);
  const next = roadBlock({ days: 4, raceName: 'Pune Half', distance: '2 runs this month', streak: null }, null);
  assertEquals(withRoadBlock(once, next, block), `${his}\n\n${next}\n${tail}`);
});

import { isMilestone, raceDayLine, raceTitle, titleDecision, matchRun, groupRunLine } from './moments.ts';

Deno.test('the countdown is written on milestone days only', () => {
  assertEquals(isMilestone(30), true);
  assertEquals(isMilestone(32), false);
  const quiet = roadBlock({ days: 32, raceName: 'Tata Mumbai Marathon', distance: '2 runs this month', streak: null, countdown: isMilestone(32) }, null);
  assertEquals(quiet, `🏃 2 runs this month\n${CREDIT}`);
  const marked = roadBlock({ days: 30, raceName: 'Tata Mumbai Marathon', distance: '2 runs this month', streak: null, countdown: isMilestone(30) }, null);
  assertEquals(marked, `🏃 2 runs this month\n🗓️ T-30 · Tata Mumbai Marathon\n${CREDIT}`);
});

Deno.test('race day says so, in the words of the distance he signed up for', () => {
  const going = [{ name: 'Tata Mumbai Marathon', date: '2027-01-17', distance: '42.2K', since: '2026-10-01T00:00:00Z' }];
  assertEquals(raceDayLine('2027-01-17T00:05:00Z', going), 'Marathon day \u00b7 Tata Mumbai Marathon');
  assertEquals(raceDayLine('2027-01-16T00:05:00Z', going), null);
  // 23:30 UTC the evening before is already race morning in India.
  assertEquals(raceDayLine('2027-01-16T23:30:00Z', going), 'Marathon day \u00b7 Tata Mumbai Marathon');
  assertEquals(raceDayLine('2027-01-17T01:00:00Z', [{ ...going[0], distance: '10K' }]), 'Race day \u00b7 Tata Mumbai Marathon');
  const block = roadBlock({ days: 0, raceName: 'Tata Mumbai Marathon', distance: '4 runs of 10K this month', streak: null, moment: 'Marathon day \u00b7 Tata Mumbai Marathon' }, null);
  assertEquals(block.split('\n')[0], '🏅 Marathon day \u00b7 Tata Mumbai Marathon');
  assertEquals(block.includes('0 days'), false);
});

Deno.test('a run he joined is named by who hosted it, with how many joined', () => {
  const run = { kind: 'shakeout', starts_at: '2027-01-16T01:00:00Z', duration_min: 45, repeats_weekly: false, hosted_by: 'Deccan Striders x Pune Roadrunners', host_name: 'Meera', joined: 14 };
  assertEquals(matchRun('2027-01-16T01:20:00Z', [run]), run);
  assertEquals(matchRun('2027-01-16T05:00:00Z', [run]), null);
  assertEquals(groupRunLine(run, false), 'Shakeout run \u00b7 hosted by Deccan Striders x Pune Roadrunners \u00b7 14 joined');
  assertEquals(groupRunLine({ ...run, kind: 'run', hosted_by: null, joined: 1 }, false), 'Group run \u00b7 hosted by Meera \u00b7 1 joined');
  assertEquals(groupRunLine({ ...run, hosted_by: null, joined: 0 }, true), 'Shakeout run');
  const weekly = { ...run, repeats_weekly: true, starts_at: '2026-12-05T00:30:00Z' };
  assertEquals(matchRun('2027-01-16T00:40:00Z', [weekly]), weekly); // six Saturdays later
  assertEquals(matchRun('2027-01-15T00:40:00Z', [weekly]), null);
});

// --- the composed line ------------------------------------------------------

Deno.test('a race day names the run after the race and its distance', () => {
  const going = [{ name: 'Tata Mumbai Marathon', date: '2027-01-17', distance: '42.2K', since: null }];
  assertEquals(raceTitle('2027-01-17T00:40:00Z', going), 'Tata Mumbai Marathon \u00b7 42.2K');
  assertEquals(raceTitle('2027-01-16T00:40:00Z', going), null);
  assertEquals(raceTitle('2027-01-18T00:40:00Z', going), null);
  assertEquals(raceTitle('2027-01-16T20:00:00Z', going), 'Tata Mumbai Marathon \u00b7 42.2K');
});

Deno.test('a name he chose himself is never changed', () => {
  const want = 'Tata Mumbai Marathon \u00b7 42.2K';
  assertEquals(titleDecision('Evening run', null, null, false), 'leave');
  assertEquals(titleDecision('Evening run', want, null, false), 'write');  // first time, ours to set
  assertEquals(titleDecision(want, want, want, false), 'leave');
});

Deno.test('once he renames ours it is never touched again', () => {
  const want = 'Tata Mumbai Marathon \u00b7 42.2K';
  assertEquals(titleDecision('Marathon morning with the club', want, want, false), 'lock');
  assertEquals(titleDecision('Marathon morning with the club', want, want, true), 'leave');
  assertEquals(titleDecision('Anything at all', want, null, true), 'leave');
});

Deno.test('the quotes under a run are short, on the subject, and from the bank', () => {
  const bank = quotesBank as Array<{ t: string; a: string; m?: number; s?: string }>;
  const marked = bank.filter((q) => q.m === 1);
  assert(marked.length >= 25, `only ${marked.length}`);
  for (const q of marked) { assert(q.t.length <= 90, q.t); assert(q.a && q.s, q.t); }
  const block = roadBlock({ days: null, raceName: null, distance: '2 runs this month', streak: null }, { t: '"Already quoted"', a: 'Someone' });
  assertEquals(block.split('\n')[1], '💬 \u201cAlready quoted\u201d \u2014 Someone');
});

Deno.test('a runner is not given a quote he has already had', () => {
  const first = pickQuote(QUOTES, 7)!;
  const second = pickQuote(QUOTES, 7, new Set([first.t]))!;
  assert(second.t !== first.t);
  const third = pickQuote(QUOTES, 7, new Set([first.t, second.t]))!;
  assert(third.t !== first.t && third.t !== second.t);
  // All used: it may repeat, but it still answers.
  assertEquals(pickQuote(QUOTES, 7, new Set(QUOTES.map((q) => q.t)))!.t, first.t);
});

Deno.test('the open quotes are short, attributed and distinct', () => {
  const open = quotesOpenBank as Array<{ t: string; a: string }>;
  assert(open.length >= 800, `only ${open.length}`);
  assertEquals(new Set(open.map((q) => q.t)).size, open.length);
  for (const q of open) { assert(q.t.length <= 80 && q.t.length >= 25, q.t); assert(q.a.length >= 4, q.t); }
  const seen = new Set<string>();
  for (let id = 20720307000; id < 20720307500; id += 1) seen.add(pickQuote(open, id)!.t);
  assert(seen.size > 300, `only ${seen.size} distinct in 500 neighbouring activities`);
});

Deno.test('a weekly run that has ended matches nothing after its last day', () => {
  const ended = { kind: 'group', starts_at: '2026-12-05T00:30:00Z', duration_min: 60, repeats_weekly: true, repeat_until: '2026-12-26', hosted_by: null, host_name: null, joined: 0 };
  assertEquals(matchRun('2026-12-26T00:40:00Z', [ended]), ended);
  assertEquals(matchRun('2027-01-02T00:40:00Z', [ended]), null);
});

Deno.test('weeks turn over at midnight on Monday in India, not in UTC', () => {
  // Sunday 23:00 IST and Monday 00:30 IST are both Sunday in UTC.
  const sunday = '2027-01-03T17:30:00Z', monday = '2027-01-03T19:00:00Z';
  assertEquals(unbrokenWeeks([sunday, monday], Date.parse('2027-01-04T06:00:00Z')), 2);
});

Deno.test('race day is the India day of the real start time', () => {
  const going = [{ name: 'Night Race', date: '2027-01-17', distance: '10K', since: null }];
  // 19:30 IST on the 17th.
  assertEquals(raceTitle('2027-01-17T14:00:00Z', going), 'Night Race · 10K');
});

import { kindOf, rideBlock, walkBlock } from './strava.ts';
import { rideMonthStat, rideStreakStat, walkWeekStat, walkStreakStat } from './stats.ts';
import { rideMoment, longestMoment } from './moments.ts';
import { weekKmStat } from './stats.ts';

Deno.test('runs, rides, walks and swims are four kinds; everything else is none', () => {
  assertEquals(kindOf({ sport_type: 'TrailRun' }), 'run');
  assertEquals(kindOf({ sport_type: 'GravelRide' }), 'ride');
  assertEquals(kindOf({ type: 'Hike' }), 'walk');
  assertEquals(kindOf({ sport_type: 'Swim' }), 'swim');
  assertEquals(kindOf({ sport_type: 'WeightTraining' }), null);
});

Deno.test('a ride block: moment or quote, the month with its climbing, the streak', () => {
  const month = rideMonthStat([{ distance_m: 60000, elevation_m: 640 }, { distance_m: 126400, elevation_m: 600 }]);
  assertEquals(month, '2 rides · 186 km · 1,240 m climbed this month');
  assertEquals(rideMonthStat([{ distance_m: 20000, elevation_m: 40 }]), '1 ride · 20 km this month');
  const now = Date.parse('2027-01-10T06:00:00Z');
  const days = ['2027-01-08T01:00:00Z', '2027-01-09T01:00:00Z', '2027-01-10T01:00:00Z'];
  assertEquals(rideStreakStat(days, now), '3 days riding in a row');
  assertEquals(rideBlock({ moment: 'Century ride', month, streak: null }, { t: 'Unused', a: 'X' }),
    `🏅 Century ride\n🚴 ${month}\n${CREDIT}`);
  assertEquals(rideBlock({ moment: null, month, streak: '3 weeks of riding unbroken' }, { t: 'Ride on.', a: 'Someone' }),
    `🚴 ${month}\n🔥 3 weeks of riding unbroken\n💬 \u201cRide on.\u201d \u2014 Someone\n${CREDIT}`);
});

Deno.test('a ride earns a moment only from real numbers', () => {
  assertEquals(rideMoment(101000, []), 'Century ride');
  assertEquals(rideMoment(60000, [40000, 50000]), 'Longest ride this month');
  assertEquals(rideMoment(60000, [40000]), null);      // one earlier ride is not enough to beat
  assertEquals(rideMoment(45000, [40000, 50000]), null);
  assertEquals(longestMoment('run', 16000, [10000, 12000]), 'Longest run this month');
  assertEquals(longestMoment('run', 16000, [10000]), null);
  // Wednesday 13 Jan 2027: Monday's 8K and today's 10.5K make the week; last Sunday's does not.
  const wk = [{ started_at: '2027-01-10T01:00:00Z', distance_m: 21000 }, { started_at: '2027-01-11T01:00:00Z', distance_m: 8000 }, { started_at: '2027-01-13T01:00:00Z', distance_m: 10500 }];
  assertEquals(weekKmStat(wk, Date.parse('2027-01-13T02:00:00Z')), '18.5 km this week');
  assertEquals(weekKmStat(wk.slice(2), Date.parse('2027-01-13T02:00:00Z')), null); // one run is not a week to tell
  assertEquals(roadBlock({ days: null, raceName: null, week: '18.5 km this week', distance: '2 runs this month', streak: '🔥 3-day streak' }, null), `🏃 18.5 km this week · 2 runs this month · 🔥 3-day streak\n${CREDIT}`);
});

Deno.test('a walk block is one plain line and the credit', () => {
  const now = Date.parse('2027-01-13T06:00:00Z'); // a Wednesday
  const dates = ['2027-01-11T01:00:00Z', '2027-01-12T01:00:00Z', '2027-01-13T01:00:00Z', '2027-01-08T01:00:00Z'];
  const week = walkWeekStat(dates, [4000, 5200, 5000], now);
  assertEquals(week, '3rd walk this week · 14.2 km walked this month');
  assertEquals(walkStreakStat(dates, now), '3 days in a row');
  assertEquals(walkBlock({ week, streak: '3 days in a row' }), `🚶 ${week} · 3 days in a row\n${CREDIT}`);
  assertEquals(walkBlock({ week, streak: null }, 'walk', { t: 'Walk on.', a: 'A. Friend' }), `🚶 ${week}\n💬 “Walk on.” — A. Friend\n${CREDIT}`);
  assert(!walkBlock({ week, streak: null, moment: 'First 1.5K swim' }, 'swim', { t: 'Walk on.', a: 'A. Friend' }).includes('Walk on'), 'a moment leaves the quote out');
  assertEquals(walkWeekStat(['2027-01-13T01:00:00Z'], [3000], now).split(' ')[0], '1st');
  assertEquals(walkWeekStat(Array(11).fill('2027-01-13T01:00:00Z'), [3000], now).split(' ')[0], '11th');
});

import { hasOurBlock } from './strava.ts';
import { isDefaultName, momentTitle } from './moments.ts';

Deno.test('ours sits one blank line under other text, and refreshing keeps it there', () => {
  const coros = '60 Training Load\n-- from COROS';
  const block = roadBlock({ days: null, raceName: null, distance: '2 runs of 10K this month', streak: '🔥 25-week streak' }, null);
  const once = withRoadBlock(coros, block, null);
  assertEquals(once, `${coros}\n\n${block}`);
  assertEquals(withRoadBlock(once, block, block), once);
  assertEquals(withRoadBlock('', block, null), block);
  assertEquals(withRoadBlock("Easy.\n", block, null), `Easy.\n\n${block}`); // his trailing newline already makes the gap
  // A block written glued on, before the marks, is replaced and given its gap.
  const old = '2 runs of 10K this month\nPowered by RunCal.link';
  assert(hasOurBlock(`${coros}\n${old}`));
  const mended = withRoadBlock(`${coros}\n${old}`, block, old);
  assertEquals(mended, `${coros}\n\n${block}`);
  assertEquals(withRoadBlock(mended, block, block), mended);
});

Deno.test('a moment names the activity only while the name is still Strava\'s own', () => {
  assert(isDefaultName('Morning Run'));
  assert(isDefaultName('Lunch Gravel Ride'));
  assert(isDefaultName('Evening Walk'));
  assert(!isDefaultName('Evening run with the club'));
  assert(!isDefaultName('Pune long run'));
  assertEquals(momentTitle('Century ride', 'Morning Ride', null), 'Century ride');
  assertEquals(momentTitle('Century ride', 'Sinhagad climb', null), null);
  assertEquals(momentTitle('Century ride', 'Century ride', 'Century ride'), 'Century ride'); // ours, kept up to date
  assertEquals(momentTitle(null, 'Morning Ride', null), null);
});

import { goalStat, startOfWeek } from './stats.ts';
import { isOn } from './strava.ts';

Deno.test('a goal line counts only what he did in that stretch', () => {
  const now = Date.parse('2027-01-13T06:00:00Z'); // Wednesday 13 Jan, IST
  const rows = [
    { started_at: '2027-01-12T01:00:00Z', distance_m: 10000 },  // this week
    { started_at: '2027-01-05T01:00:00Z', distance_m: 21100 },  // this month, last week
    { started_at: '2026-12-30T01:00:00Z', distance_m: 42200 },  // last year
  ];
  assertEquals(new Date(startOfWeek(now) + 330 * 60000).toISOString().slice(0, 10), '2027-01-11'); // Monday
  assertEquals(goalStat(rows, { month_km: 150 }, 'run', now), '31/150 km this month ▰▰▱▱▱▱▱▱▱▱');
  assertEquals(goalStat(rows, { week_km: 10 }, 'run', now), '10 km this week · goal reached ✓');
  assertEquals(goalStat(rows, { year_km: 1000 }, 'run', now), '31/1,000 km this year ▱▱▱▱▱▱▱▱▱▱');
  assertEquals(goalStat(rows, { week_count: 4 }, 'ride', now), '1/4 rides this week ▰▰▱▱▱▱▱▱▱▱');
  assertEquals(goalStat(rows, { week_count: 4, month_km: 20 }, 'run', now), '31 km this month · goal reached ✓'); // month first
  assertEquals(goalStat(rows, undefined, 'run', now), null);
  assertEquals(goalStat(rows, {}, 'run', now), null);
});

Deno.test('the goal line sits under the numbers, and a switch never touched is on', () => {
  const block = roadBlock({ days: null, raceName: null, distance: '2 runs this month', streak: null, goal: '31/150 km this month' }, null);
  assertEquals(block, `🏃 2 runs this month\n🎯 31/150 km this month\n${CREDIT}`);
  assertEquals(walkBlock({ week: '1st walk this week · 3.0 km walked this month', streak: null, goal: '1/5 walks this week' }).split('\n')[1], '🎯 1/5 walks this week');
  assert(isOn({}, 'quotes'));
  assert(isOn(null, 'run'));
  assert(!isOn({ quotes: false }, 'quotes'));
});

import { nameFor } from './moments.ts';

Deno.test('each kind of name answers to its own switch', () => {
  const both = { race: true, moments: true };
  assertEquals(nameFor('Tata Mumbai Marathon · 42.2K', null, 'Morning Run', null, both), 'Tata Mumbai Marathon · 42.2K');
  assertEquals(nameFor('Tata Mumbai Marathon · 42.2K', null, 'Morning Run', null, { race: false, moments: true }), null);
  // Race-day switch off must not take moment names with it.
  assertEquals(nameFor(null, 'Century ride', 'Morning Ride', null, { race: false, moments: true }), 'Century ride');
  assertEquals(nameFor(null, 'Century ride', 'Morning Ride', null, { race: true, moments: false }), null);
  assertEquals(nameFor(null, 'Century ride', 'Sinhagad climb', null, both), null);
});

Deno.test('a goal line counts up to the run itself, however late it syncs', () => {
  // Sunday 17 Jan, 21:00 IST; synced Monday morning, after the week turned over.
  const run = { started_at: '2027-01-17T15:30:00Z', distance_m: 12000 };
  const rows = [{ started_at: '2027-01-12T01:00:00Z', distance_m: 10000 }, run];
  assertEquals(goalStat(rows, { week_km: 30 }, 'run', Date.parse('2027-01-18T01:00:00Z')), '0/30 km this week ▱▱▱▱▱▱▱▱▱▱');
  assertEquals(goalStat(rows, { week_km: 30 }, 'run', Date.parse(run.started_at)), '22/30 km this week ▰▰▰▰▰▰▰▱▱▱');
});

import { signStateWith, checkStateWith, STATE_TTL_MS, quoteKind, quotesFor } from './strava.ts';

Deno.test('a sign-up state is refused when forged, stale or from another start', async () => {
  const now = Date.parse('2027-01-10T06:00:00Z');
  const s = await signStateWith('secret', 'signup', 'browser-abc-123456789', now);
  assertEquals(await checkStateWith('secret', s, now + 60_000), { purpose: 'signup', browser: 'browser-abc-123456789' });
  assertEquals(await checkStateWith('secret', s, now + STATE_TTL_MS + 1), null);        // stale
  assertEquals(await checkStateWith('other', s, now), null);                            // wrong key
  const [p, at, , sig] = s.split('.');
  assertEquals(await checkStateWith('secret', `${p}.${at}.someone-else-12345678.${sig}`, now), null); // swapped browser
  assertEquals(await checkStateWith('secret', `${s}.x`, now), null);
});

Deno.test('race day keeps a name he wrote, and a warm-up is not the race', () => {
  const going = [{ name: 'Tata Mumbai Marathon', date: '2027-01-17', distance: '42.2K', since: null }];
  const race = raceTitle('2027-01-17T00:40:00Z', going, 42500);
  assertEquals(race, 'Tata Mumbai Marathon \u00b7 42.2K');
  assertEquals(raceTitle('2027-01-17T00:10:00Z', going, 2000), null);            // 2 km warm-up
  assertEquals(raceDayLine('2027-01-17T00:10:00Z', going, 2000), null);
  const on = { race: true, moments: true };
  assertEquals(nameFor(race, null, 'Morning Run', null, on), race);
  assertEquals(nameFor(race, null, 'Sub-4 at last!! 🎉', null, on), null);       // his own words stay
  assertEquals(nameFor(race, null, race!, race, on), race);                       // ours, kept
});

Deno.test('quarter goals count from the first of the quarter in India, and quote kinds filter the bank', () => {
  // 2 Apr 2026, 06:00 IST: the quarter began on 1 Apr, so a 31 Mar run does not count.
  const now = Date.parse('2026-04-02T00:30:00Z');
  const rows = [{ started_at: '2026-03-31T01:00:00Z', distance_m: 20000 }, { started_at: '2026-04-01T01:00:00Z', distance_m: 12000 }];
  assertEquals(goalStat(rows, { quarter_km: 300 }, 'run', now), '12/300 km this quarter ▱▱▱▱▱▱▱▱▱▱');
  assertEquals(quoteKind({ t: 'Stay hard.', c: 'goggins' }), 'grit');
  assertEquals(quoteKind({ t: 'A patient mind is the best remedy for trouble.' }), 'calm');
  const bank = [{ t: 'a', k: 'grit' as const }, { t: 'b', k: 'calm' as const }, { t: 'c', k: null }];
  assertEquals(quotesFor(bank, 'calm').map((q) => q.t), ['b']);
  assertEquals(quotesFor(bank, 'any').length, 3);
  assertEquals(quotesFor([{ t: 'c', k: null }], 'grit').length, 1);
});

import { firstMoment, smartTitle, feelOf, shapeOf } from './moments.ts';
Deno.test('firsts are said once, at the biggest distance reached', () => {
  assertEquals(firstMoment('run', 21150, [12000, 18000]), 'First half marathon');
  assertEquals(firstMoment('run', 21150, [21100]), null);
  assertEquals(firstMoment('run', 42300, [21100]), 'First marathon');
  assertEquals(firstMoment('ride', 101000, [60000]), 'First 100K ride');
  assertEquals(firstMoment('ride', 30000, []), null);
  assertEquals(firstMoment('walk', 30000, []), null);
});

Deno.test('a name from the day says the one thing most worth saying, in a word or two', () => {
  // Sunday 15 Mar 2026, 05:40 IST.
  const f = { kind: 'run' as const, distanceM: 10050, startedAt: '2026-03-15T00:10:00Z', elevationM: 20 };
  const a = smartTitle(f, 123456)!;
  assertEquals(smartTitle(f, 123456), a, 'the same activity always gets the same name');
  assert(/^(Dawn|First-light) 10K$/.test(a) && !isDefaultName(a), a);
  // Daytime goes by its weekday; a run needs no noun, other sports have one.
  const noon = { ...f, startedAt: '2026-03-15T06:30:00Z' };
  assertEquals(smartTitle(noon, 1), 'Sunday 10K');
  assertEquals(smartTitle({ ...noon, kind: 'ride', distanceM: 41600 }, 1), 'Sunday 42K ride');
  assertEquals(smartTitle({ ...noon, trail: true }, 1), 'Sunday 10K trail');
  assertEquals(smartTitle({ ...noon, distanceM: 21150 }, 1), 'Sunday half marathon');
  assertEquals(smartTitle({ ...noon, kind: 'swim', distanceM: 820 }, 1), 'Sunday 800 m swim');
  // What it was beats when it was: pacing, then his own recent runs, then hills and air.
  const km = (secs: number[]) => secs.map((t) => ({ distance: 1000, moving_time: t }));
  assertEquals(smartTitle({ ...noon, splits: km([330, 325, 315, 310, 300, 292]) }, 1), 'Progression 10K');
  assertEquals(smartTitle({ ...noon, splits: km([300, 320, 320, 320, 295, 290]) }, 1), 'Negative split 10K');
  assert(/^(Even|Metronome) 10K$/.test(smartTitle({ ...noon, splits: km([300, 301, 299, 300, 302, 300]) }, 1)!));
  assert(/^(Long|Big) 18K$/.test(smartTitle({ ...noon, distanceM: 18000, feel: 'long' }, 1)!));
  assertEquals(smartTitle({ ...noon, distanceM: 21150, feel: 'long' }, 1), 'Sunday half marathon', 'a half marathon is not also called long');
  assert(/^(Hilly|Hill) 10K$/.test(smartTitle({ ...noon, elevationM: 160 }, 1)!));
  assert(/^(Humid|Muggy) 10K$/.test(smartTitle({ ...noon, wx: { c: 27, rh: 90, aqi: null } }, 1)!));
  assert(/^(Easy|Gentle) 10K$/.test(smartTitle({ ...noon, feel: 'easy' }, 1)!));
  // Pacing needs five whole km; a shorter run says something else.
  assertEquals(smartTitle({ ...noon, distanceM: 4100, splits: km([330, 320, 300, 290]) }, 1), 'Sunday 4.1K');
  // An adjective can carry the hour, when the hour is worth naming.
  const dawnHumid = new Set(Array.from({ length: 40 }, (_, i) => smartTitle({ ...f, wx: { c: 26, rh: 92, aqi: null } }, i)));
  assert([...dawnHumid].some((n) => /^(Humid|Muggy) (dawn|first-light) 10K$/.test(n!)), [...dawnHumid].join(', '));
  assert([...dawnHumid].every((n) => n!.split(' ').length <= 3), 'never more than three words');
  // One more fact at most: the race ahead, else a round streak.
  assertEquals(smartTitle({ ...noon, distanceM: 4100, race: { name: 'Pune Half', days: 1 } }, 7), 'T-1 · Sunday 4.1K');
  assertEquals(smartTitle({ ...noon, race: { name: 'Pune Half', days: 9 }, streakDays: 30 }, 7), 'T-9 · Sunday 10K');
  assertEquals(smartTitle({ ...noon, streakDays: 30 }, 7), 'Sunday 10K · day 30');
  assertEquals(smartTitle({ ...noon, streakDays: 12 }, 7), 'Sunday 10K', 'only round streaks go in the name');
  // Office stairs: 380 m with 27 m up is not a hill, and reads in metres, not 0.4K.
  const stairs = Array.from({ length: 30 }, (_, i) => smartTitle({ kind: 'walk', distanceM: 380, startedAt: '2026-03-19T11:38:00Z', elevationM: 27 }, i)!);
  for (const n of stairs) assert(!/hill|0\.4K/i.test(n) && /380 m walk/.test(n), n);
  assertEquals(smartTitle({ kind: 'walk', hike: true, distanceM: 9200, startedAt: '2026-03-15T06:30:00Z', elevationM: 740 }, 3)?.replace(/^Hill /, 'Hilly '), 'Hilly 9.2K trek · 740 m up');
  // 26 Jan is Republic Day, whatever the weekday.
  const rd = new Set(Array.from({ length: 40 }, (_, i) => smartTitle({ ...f, startedAt: '2026-01-26T01:00:00Z' }, i)));
  assertEquals([...rd], ['Republic Day 10K']);
});

Deno.test('a name from the day only replaces Strava\u2019s own, and never a moment', () => {
  assertEquals(nameFor(null, null, 'Morning Run', null, { race: false, moments: true }, 'Sunday 10K run'), 'Sunday 10K run');
  assertEquals(nameFor(null, null, 'Tempo with Ravi', null, { race: false, moments: true }, 'Sunday 10K run'), null);
  assertEquals(nameFor(null, 'First half marathon', 'Morning Run', null, { race: false, moments: true }, 'Sunday 21K run'), 'First half marathon');
});

import { brickLine } from './moments.ts';
import { gearOf, walkBlock as walkOrSwim } from './strava.ts';
import { walkWeekStat as weekStat, goalStat as goalOf } from './stats.ts';
Deno.test('a run straight off the bike is a brick; a run before the ride too is a duathlon session', () => {
  const ride = { sport_type: 'Ride', started_at: '2026-03-15T00:00:00Z', moving_time_s: 5400, distance_m: 40200 };
  const run = { started_at: '2026-03-15T01:40:00Z', distance_m: 6000 }; // 10 min after the ride ends
  assertEquals(brickLine(run, [ride]), 'Brick · 40K ride → 6K run');
  assertEquals(brickLine({ ...run, started_at: '2026-03-15T02:30:00Z' }, [ride]), null); // an hour later: two sessions
  const before = { sport_type: 'Run', started_at: '2026-03-14T23:25:00Z', moving_time_s: 1800, distance_m: 5000 };
  assertEquals(brickLine(run, [before, ride]), 'Duathlon session · 5K run → 40K ride → 6K run');
  assertEquals(brickLine(run, [{ ...ride, sport_type: 'Walk' }]), null);
});

Deno.test('swims count like walks, firsts at the triathlon swim distances, and gear is read as Strava counts it', () => {
  assertEquals(firstMoment('swim', 1910, [1000, 1200]), 'First 1.9K swim');
  assertEquals(firstMoment('swim', 1910, [1950]), null);
  assertEquals(kindOf({ sport_type: 'Swim' }), 'swim');
  const w = weekStat(['2026-03-16T01:00:00Z'], [1500, 2000], Date.parse('2026-03-16T02:00:00Z'), 'swim', 'swum');
  assertEquals(w, '1st swim this week · 3.5 km swum this month');
  assertStringIncludes(walkOrSwim({ week: w, streak: null }, 'swim'), '🏊 1st swim');
  assertEquals(gearOf({ shoes: [{ id: 'g1', name: 'Pegasus 41', distance: 712345, retired: false }], bikes: [{ id: 'b2', name: 'Roadie', distance: 1000000 }] }),
    [{ id: 'g1', name: 'Pegasus 41', kind: 'shoe', km: 712.3, retired: false }, { id: 'b2', name: 'Roadie', kind: 'bike', km: 1000, retired: false }]);
  assertEquals(gearOf({}), []);
  assertEquals(goalOf([{ started_at: '2026-03-16T01:00:00Z', distance_m: 1500, moving_time_s: 5400 }], { week_h: 6 }, 'swim', Date.parse('2026-03-16T02:00:00Z')), '1.5/6 h this week ▰▰▱▱▱▱▱▱▱▱');
  assert(/^(Dawn|First-light) 800 m swim$/.test(smartTitle({ kind: 'swim', distanceM: 800, startedAt: '2026-03-15T00:10:00Z' }, 1)!));
});

import { weatherLine, atHour, roadBlock as roadBlockW, rideBlock as rideBlockW } from './strava.ts';
Deno.test('the weather line says what matters, and nothing when it is unknown', () => {
  assertEquals(weatherLine({ c: 28.6, rh: 78.2, aqi: 141.6 }), '29°C · humid 78% · AQI 142');
  assertEquals(weatherLine({ c: 18, rh: 50, aqi: null }), '18°C');
  assertEquals(weatherLine(null), null);
  assertEquals(weatherLine({ c: NaN, rh: 80, aqi: 50 }), null);
});
Deno.test('the weather is read for the hour the activity started in', () => {
  const times = ['2026-12-16T00:00', '2026-12-16T01:00', '2026-12-16T02:00'];
  // 06:40 IST is 01:10 UTC.
  assertEquals(atHour(times, [20, 21, 22], '2026-12-16T01:10:00Z'), 21);
  assertEquals(atHour(times, [20, null, 22], '2026-12-16T01:10:00Z'), null);
  assertEquals(atHour(times, [20, 21, 22], '2026-12-17T01:10:00Z'), null);
  assertEquals(atHour(undefined, undefined, '2026-12-16T01:10:00Z'), null);
});
Deno.test('the weather sits under the main line of a run and a ride', () => {
  const run = roadBlockW({ days: null, raceName: null, distance: '3 runs this month', streak: null, weather: '29°C · AQI 90' }, null).split('\n');
  assertEquals(run[1], '🌡️ 29°C · AQI 90');
  const ride = rideBlockW({ moment: null, month: '200 km this month', streak: null, weather: '22°C' }, null).split('\n');
  assertEquals(ride[1], '🌡️ 22°C');
  assert(!roadBlockW({ days: null, raceName: null, distance: 'x', streak: null }, null).includes('🌡️'));
});

Deno.test('a run is long, quick or easy only next to his own last four weeks', () => {
  const usual = Array.from({ length: 5 }, () => ({ distance_m: 6000, moving_time_s: 6000 * 0.36 })); // 6:00/km
  assertEquals(feelOf({ distance_m: 12000, moving_time_s: 12000 * 0.36 }, usual), 'long');
  assertEquals(feelOf({ distance_m: 6000, moving_time_s: 6000 * 0.33 }, usual), 'quick');
  assertEquals(feelOf({ distance_m: 6000, moving_time_s: 6000 * 0.40 }, usual), 'easy');
  assertEquals(feelOf({ distance_m: 6000, moving_time_s: 6000 * 0.36 }, usual), null);
  assertEquals(feelOf({ distance_m: 12000, moving_time_s: 4000 }, usual.slice(0, 3)), null); // too few to say
});

Deno.test('names use only the words that are true of the run and its air', () => {
  const f = { kind: 'run' as const, distanceM: 10050, startedAt: '2026-03-15T00:10:00Z', elevationM: 20 };
  const all = (x: object) => Array.from({ length: 80 }, (_, i) => smartTitle({ ...f, ...x }, i)!.toLowerCase()).join(' | ');
  const plain = all({});
  for (const w of ['easy', 'quick', 'hot', 'humid', 'smoggy', 'long ']) assert(!plain.includes(w), w);
  // One word, the one that matters most: sticky air over heat, heat over how it felt.
  const humid = all({ feel: 'easy', wx: { c: 33, rh: 88, aqi: 40 } });
  assert(/humid|muggy/.test(humid) && !/easy|gentle|hot|warm|smoggy|hazy|quick|chilly/.test(humid), humid);
  const hot = all({ feel: 'easy', wx: { c: 33, rh: 50, aqi: 40 } });
  assert(/hot|warm/.test(hot) && !/easy|gentle|humid/.test(hot), hot);
  assert(/easy|gentle/.test(all({ feel: 'easy' })));
  assert(/smoggy|hazy/.test(all({ wx: { c: 25, rh: 40, aqi: 180 } })));
  // A hike that climbs is a trek, with the climb when nothing else is said.
  const trek = smartTitle({ kind: 'walk', hike: true, distanceM: 9000, startedAt: '2026-03-15T01:30:00Z', elevationM: 744 }, 3)!;
  assert(/trek/i.test(trek) && trek.endsWith('740 m up'), trek);
  assert(!/trek/i.test(smartTitle({ kind: 'walk', hike: true, distanceM: 9000, startedAt: '2026-03-15T01:30:00Z', elevationM: 120 }, 3)!));
});

import { pbLine } from './strava.ts';
import { milestoneStat } from './stats.ts';
Deno.test('a PB line from the best efforts Strava marked, the two longest', () => {
  const e = (name: string, distance: number, elapsed_time: number, pr_rank: number | null) => ({ name, distance, elapsed_time, pr_rank });
  assertEquals(pbLine([e('400m', 400, 90, 1), e('1K', 1000, 250, 2), e('5K', 5000, 1450, 1), e('10K', 10000, 3062, 1), e('Half-Marathon', 21097, 7000, 3)]), 'PB · 5K 24:10 · 10K 51:02');
  assertEquals(pbLine([e('Half-Marathon', 21097, 6905, 1)]), 'PB · Half marathon 1:55:05');
  // Second best, a 400 m and nothing at all say nothing.
  assertEquals(pbLine([e('5K', 5000, 1450, 2), e('400m', 400, 90, 1)]), null);
  assertEquals(pbLine(undefined), null);
});
Deno.test('a milestone only on the run that crosses it', () => {
  assertEquals(milestoneStat(995000, 1004000, 2026), '1,000 km of running in 2026');
  assertEquals(milestoneStat(96000, 101000, 2026), '100 km of running in 2026');
  assertEquals(milestoneStat(1498000, 1510000, 2026), '1,500 km of running in 2026');
  assertEquals(milestoneStat(1004000, 1014000, 2026), null);
  assertEquals(milestoneStat(0, 8000, 2026), null);
});
Deno.test('the PB and milestone lines sit under the moment, above the numbers', () => {
  const b = roadBlock({ days: null, raceName: null, distance: '2 runs of 10K this month', streak: null, pb: 'PB · 10K 51:02', milestone: '500 km of running in 2026' }, null).split('\n');
  assertEquals(b.slice(0, 3), ['🥇 PB · 10K 51:02', '◆ 500 km of running in 2026', '🏃 2 runs of 10K this month']);
});

import { squaresOf, cityAt, cityGrid, exploreStat, routeArt, paceBars, decodePolyline } from './art.ts';
import { everestStat, milestoneStat as ms2 } from './stats.ts';
import cities from './cities.json' with { type: 'json' };
import siteCities from '../../../data/cities.json' with { type: 'json' };
// Google's own example line: (38.5, -120.2), (40.7, -120.95), (43.252, -126.453).
const LINE = '_p~iF~ps|U_ulLnnqC_mqNvxq`@';
Deno.test('the function keeps the same cities as the site', () => assertEquals(cities, siteCities));
Deno.test('squares around a city, counted only when the activity adds some', () => {
  assertEquals(decodePolyline(LINE)[2], [43.252, -126.453]);
  const pune = cities.Pune;
  assertEquals(cityAt([18.53, 73.86], cities), 'Pune');
  assertEquals(cityAt([10, 10], cities), null);
  const grid = cityGrid(pune);
  assert(grid.size > 200 && grid.size < 400, `grid ${grid.size}`);
  // A short east-west line through the centre: a few squares, every one of them new.
  const enc = (pts: number[][]) => { let o = '', pa = 0, po = 0; const e = (v: number) => { v = v < 0 ? ~(v << 1) : v << 1; let s = ''; while (v >= 0x20) { s += String.fromCharCode((0x20 | (v & 0x1f)) + 63); v >>= 5; } return s + String.fromCharCode(v + 63); };
    for (const [la, lo] of pts) { const a = Math.round(la * 1e5), b = Math.round(lo * 1e5); o += e(a - pa) + e(b - po); pa = a; po = b; } return o; };
  const run = squaresOf(enc([[18.52, 73.80], [18.52, 73.90]]));
  assert(run.size >= 4 && run.size <= 6, `squares ${run.size}`);
  const said = exploreStat(new Set(), run, 'Pune', pune)!;
  assert(new RegExp(`^\\+${run.size} new squares · ${run.size}/${grid.size} around Pune \\(\\d+%\\)$`).test(said), said);
  assertEquals(exploreStat(run, run, 'Pune', pune), null);
  // The route in braille: three lines of ten, never empty.
  const art = routeArt(enc([[18.52, 73.80], [18.53, 73.82], [18.51, 73.84], [18.52, 73.86]]))!;
  assertEquals(art.split('\n').map((l) => l.length), [10, 10, 10]);
  assert(/[\u2801-\u28ff]/.test(art));
  assertEquals(routeArt(''), null);
});
Deno.test('pace bars: taller is faster, three km or more', () => {
  const km = (s: number) => ({ distance: 1000, moving_time: s });
  assertEquals(paceBars([km(420), km(360), km(400)]), '▁█▃');
  assertEquals(paceBars([km(420), km(420), km(420)]), '▄▄▄');
  assertEquals(paceBars([km(420), km(360)]), null);
});
Deno.test('rides and walks get their year totals; rides Everest too', () => {
  assertEquals(ms2(980000, 1020000, 2026, 'riding'), '1,000 km of riding in 2026');
  assertEquals(everestStat(8700, 9000, 2026), 'Everest climbed in 2026 · 9,000 m');
  assertEquals(everestStat(17000, 17800, 2026), 'Everest × 2 climbed in 2026 · 17,800 m');
  assertEquals(everestStat(9000, 9500, 2026), null);
  const b = rideBlockW({ moment: null, month: '4 rides · 186 km this month', streak: null, milestone: '1,000 km of riding in 2026', explore: '+2 new squares · 40/300 around Pune (13%)', art: '⠁⠂' }, null).split('\n');
  assertEquals(b.slice(0, 3), ['◆ 1,000 km of riding in 2026', '🧭 +2 new squares · 40/300 around Pune (13%)', '🚴 4 rides · 186 km this month']);
  assertEquals(b[b.length - 2], '⠁⠂');
});
Deno.test('a block written with the longer credit is still ours', () => assert(hasOurBlock('x\n↳ RunCal.link · India’s race calendar')));

Deno.test('a runner gets max calls per window, then waits', () => {
  const over = limiter(2, 60_000);
  assertEquals([over('a', 0), over('a', 1), over('a', 2), over('b', 2)], [false, false, true, false]);
  assertEquals(over('a', 60_000), false);
});

import { sunAt, moonAngle, skyLine } from './strava.ts';
Deno.test('sunrise is the local day’s, to within a couple of minutes', () => {
  const ist = (ms: number | null) => ms === null ? null : new Date(ms + 330 * 60000).toISOString().slice(11, 16);
  // Published times: Delhi 05:23 on 21 June, 07:10 on 21 December; Chennai 06:25.
  const near = (got: string | null, want: string) => {
    const m = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3));
    assert(got !== null && Math.abs(m(got) - m(want)) <= 2, `${got} vs ${want}`);
  };
  const sunRise = (...a: [number, number, number]) => sunAt(...a)?.rise ?? null;
  near(ist(sunRise(28.61, 77.21, Date.parse('2026-06-21T00:00:00Z'))), '05:23');
  near(ist(sunRise(28.61, 77.21, Date.parse('2026-12-21T00:00:00Z'))), '07:10');
  near(ist(sunRise(13.08, 80.27, Date.parse('2026-12-21T00:00:00Z'))), '06:25');
  near(ist(sunAt(28.61, 77.21, Date.parse('2026-12-21T00:00:00Z'))!.set), '17:29'); // Delhi's published sunset
  // 04:50 IST is still the previous day in UTC: the sunrise is that morning's.
  assertEquals(new Date(sunRise(18.52, 73.86, Date.parse('2026-12-20T23:20:00Z'))! + 330 * 60000).toISOString().slice(0, 10), '2026-12-21');
  assertEquals(sunAt(69.65, 18.96, Date.parse('2026-12-21T06:00:00Z')), null); // polar night
});
Deno.test('the sunrise line only for a start before sunrise', () => {
  const pune = { start_latlng: [18.52, 73.86], sport_type: 'Run' };
  // Sunrise in Pune on 21 December is about 07:02 IST.
  assertEquals(skyLine({ ...pune, start_date: '2026-12-21T00:00:00Z', elapsed_time: 3000 }), '🌅 Done 42 min before sunrise');
  assertEquals(skyLine({ ...pune, start_date: '2026-12-21T00:45:00Z', elapsed_time: 3600 }), '🌅 Started 47 min before sunrise');
  assertEquals(skyLine({ ...pune, start_date: '2026-12-20T23:00:00Z', elapsed_time: 600 }), '🌅 Done 2 h 22 min before sunrise');
  assertEquals(skyLine({ ...pune, start_date: '2026-12-21T01:40:00Z', elapsed_time: 3600 }), null); // after sunrise
  assertEquals(skyLine({ ...pune, start_date: '2026-12-20T21:00:00Z', elapsed_time: 3600 }), null); // a night run
  assertEquals(skyLine({ ...pune, start_date: '2026-12-21T00:00:00Z', trainer: true }), null);
  assertEquals(skyLine({ start_latlng: [], start_date: '2026-12-21T00:00:00Z' }), null);
  assert(roadBlockW({ days: null, raceName: null, distance: '1 run', streak: null, weather: '18°C', sky: '🌅 Done 41 min before sunrise' }, null).includes('🌡️ 18°C\n🌅 Done 41 min before sunrise'));
});
Deno.test('the moon is full when the almanac says so', () => {
  // US Naval Observatory, 2026, UTC: every full moon, and a new moon and a first quarter.
  for (const t of ['01-03T10:03', '02-01T22:09', '03-03T11:38', '04-02T02:12', '05-01T17:23', '05-31T08:45', '06-29T23:56', '07-29T14:36', '08-28T04:18', '09-26T16:49', '10-26T04:12', '11-24T14:53', '12-24T01:28']) {
    const off = Math.abs(moonAngle(Date.parse(`2026-${t}:00Z`)) - 180);
    assert(off < 0.3, `${t} off by ${off}`);
  }
  assert(Math.abs(moonAngle(Date.parse('2026-02-24T12:27:00Z')) - 90) < 0.6);
  const fresh = moonAngle(Date.parse('2026-02-17T12:01:00Z'));
  assert(Math.min(fresh, 360 - fresh) < 0.6);
});
Deno.test('a full-moon night: in the dark, and only within about half a day of it', () => {
  // Full on 24 December 2026 at 06:58 IST.
  const pune = { start_latlng: [18.52, 73.86], sport_type: 'Run', elapsed_time: 3000 };
  assertEquals(skyLine({ ...pune, start_date: '2026-12-24T00:00:00Z' }), '🌅 Done 43 min before sunrise · 🌕 full moon'); // 05:30
  assertEquals(skyLine({ ...pune, start_date: '2026-12-23T15:00:00Z' }), '🌕 Full-moon run'); // 20:30 the evening before
  assertEquals(skyLine({ ...pune, sport_type: 'Hike', start_date: '2026-12-23T21:30:00Z' }), '🌕 Full-moon hike'); // 03:00
  assertEquals(skyLine({ ...pune, start_date: '2026-12-24T01:15:00Z' }), '🌅 Started 18 min before sunrise'); // 06:45, already light
  assertEquals(skyLine({ ...pune, start_date: '2026-12-24T06:00:00Z' }), null); // noon
  assertEquals(skyLine({ ...pune, start_date: '2026-12-21T15:00:00Z' }), null); // three nights early
  assertEquals(skyLine({ ...pune, start_date: '2026-12-23T15:00:00Z', trainer: true }), null);
});

import { journeyStat, yearMarks } from './stats.ts';
import journey from './journey.json' with { type: 'json' };
import siteJourney from '../../../data/journey.json' with { type: 'json' };
Deno.test('the road from Srinagar to Kanyakumari', () => {
  assertEquals(journey, siteJourney);
  // Each city's kilometres are the straight lines from the one before it.
  const rad = Math.PI / 180;
  let km = 0;
  for (let i = 1; i < journey.length; i += 1) {
    const [a, b] = [journey[i - 1], journey[i]];
    const h = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lon - a.lon) * rad / 2) ** 2;
    km += 2 * 6371 * Math.asin(Math.sqrt(h));
    assert(Math.abs(km - b.km) < 1, `${b.name} ${km} vs ${b.km}`);
  }
  assertEquals(journeyStat(0, 5000, 2026), null); // at the start line
  assertEquals(journeyStat(835000, 845000, 2026), 'Srinagar to Agra run in 2026 · 839 km, on the way to Kanyakumari');
  assertEquals(journeyStat(845000, 855000, 2026), null); // said once
  assertEquals(journeyStat(3005000, 3015000, 2026), 'Srinagar to Kanyakumari run in 2026 · 3,011 km');
  assertEquals(yearMarks(145000, 155000, 2026), 'Srinagar to Jammu run in 2026 · 150 km, on the way to Kanyakumari');
  assertEquals(yearMarks(495000, 505000, 2026), '500 km of running in 2026');
  assertEquals(yearMarks(100, 200, 2026), null);
});

import { sessionOf, sessionLine } from './workout.ts';
import { raceDayLines, roadLine, finishLine } from './race.ts';
import RACE_FACTS from './race-facts.json' with { type: 'json' };
import RACES from '../../../data/races.json' with { type: 'json' };
{
  const start = '2027-01-17T00:10:00Z', ago = (d: number, km: number) => ({ started_at: new Date(Date.parse(start) - d * 86400000).toISOString(), distance_m: km * 1000 });
  const kms = (...t: number[]) => t.map((x) => ({ distance: 1000, elapsed_time: x }));
  const race = { slug: 'x', name: 'Tata Mumbai Marathon', date: '2027-01-17', distance: '42.2K', since: '2026-10-13T06:00:00Z' };
  const f = { startedAt: start, distanceM: 42400, splits: null, before: null, runs: null };

  Deno.test('the road to a race counts from the day they said yes', () => {
    const runs = [ago(120, 30), ago(90, 10), ago(40, 32), ago(10, 12), ago(0.02, 2), ago(5, 0.4)];
    assertEquals(roadLine(start, race.since, runs), '3 runs and 54 km in the 96 days since saying yes, longest 32 km');
    // Said yes last week, or no day known: twelve weeks.
    assertEquals(roadLine(start, '2027-01-12T06:00:00Z', [...runs, ago(80, 20)]), '3 runs and 64 km in the 12 weeks before, longest 32 km');
    assertEquals(roadLine(start, null, [ago(3, 10), ago(5, 10)]), null);
  });
  Deno.test('the finish line is only said when the splits show it', () => {
    assertEquals(finishLine(kms(360, 360, 350, 340, 330)), 'Last 2 km 0:50 faster than the first 2');
    assertEquals(finishLine(kms(295, 310, 310, 310, 310, 310, 310, 310, 310, 290)), 'Fastest km of the day was km 10 of 10');
    assertEquals(finishLine(kms(300, 310, 320, 330, 340)), null);
    assertEquals(finishLine(kms(300, 310)), null);
    assertEquals(finishLine([...kms(300, 310, 320, 330), { distance: 1000 }]), null);
    assertEquals(finishLine(undefined), null);
  });
  Deno.test('a race day tells of the race and the runner, and only what is known', () => {
    assertEquals(raceDayLines(race, {}, f), []);
    assertEquals(raceDayLines(race, { x: { t: 'A fact.' } }, { ...f, before: 2 }), ['📍 A fact.', '🏁 3rd run of 42.2 km or more']);
    assertEquals(raceDayLines(race, {}, { ...f, before: 0 }), []);  // the first is the moment's to tell
    assertEquals(raceDayLines(race, {}, { ...f, before: 10 }), ['🏁 11th run of 42.2 km or more']);
    // A route fact is only for the distances that run it.
    const route = { x: { t: 'Past the lake.', km: 21 } };
    assertEquals(raceDayLines({ ...race, distance: '21.1K' }, route, f), ['📍 Past the lake.']);
    assertEquals(raceDayLines({ ...race, distance: '10K' }, route, f), []);
    assertEquals(raceDayLines({ ...race, distance: null }, route, f), []);
    // Stopped short: nothing about a finish.
    assertEquals(raceDayLines(race, {}, { ...f, distanceM: 30000, before: 2, splits: kms(360, 360, 350, 340, 330) }), []);
    assertEquals(raceDayLines({ ...race, distance: 'Dream Run' }, {}, { ...f, distanceM: 5900, before: null }), []);
  });
  Deno.test('on the race the block drops the totals, the goal and the quote', () => {
    const input = { days: null, raceName: null, moment: 'First marathon · Tata Mumbai Marathon', distance: '5 runs this month', week: '50 km this week', streak: '9 days', goal: '1 of 2', explore: '+3', sky: 'x', pb: 'PB · Marathon 4:05:10', raceDay: ['📍 A fact.'] };
    assertEquals(roadBlock(input, { t: 'q', a: 'a' }), `🏅 First marathon · Tata Mumbai Marathon\n🥇 PB · Marathon 4:05:10\n📍 A fact.\n${CREDIT}`);
    assert(roadBlock({ ...input, raceDay: null }, null).includes('50 km this week'));
  });
  Deno.test('every race fact is short, has its page, and belongs to a race on the calendar', () => {
    const slugs = new Set(RACES.races.map((r) => r.slug));
    for (const [slug, x] of Object.entries(RACE_FACTS as Record<string, { t: string; src: string }>)) {
      assert(slugs.has(slug), slug);
      assert(x.t.length >= 15 && x.t.length <= 120 && /\.$/.test(x.t) && !/[!—]/.test(x.t), `${slug}: ${x.t}`);
      assert(/^https?:\/\//.test(x.src), slug);
    }
  });
  Deno.test('the weather is off until ticked', () => {
    assert(!isOn({}, 'weather') && !isOn(null, 'weather') && isOn({ weather: true }, 'weather') && isOn({}, 'sunrise'));
  });
  const lap = (distance: number, elapsed_time: number, moving_time = elapsed_time) => ({ distance, elapsed_time, moving_time });
  const reps = (m: number, times: number[], rest = lap(200, 90)) => [lap(2000, 720), ...times.flatMap((t) => [lap(m, t), rest]), lap(1500, 560)];
  const said = (laps: unknown) => { const s = sessionOf(laps); return s && sessionLine(s); };
  Deno.test('a speed session is told from its laps', () => {
    assertEquals(said(reps(800, [195, 193, 194, 192, 193, 190])), '⏱️ 6 × 800 m · 3:13 average · the last one fastest');
    assertEquals(said(reps(403, [92, 90, 93, 91])), '⏱️ 4 × 400 m · 1:32 average');
    assertEquals(said(reps(1000, [250, 252, 249, 251], lap(20, 120, 15))), '⏱️ 4 × 1 km · 4:11 average · all within 3 s'); // standing rests
    assertEquals(said(reps(400, [96, 94, 92], lap(400, 180))), '⏱️ 3 × 400 m · 1:34 average · each one faster than the last'); // jogs as long as the reps
    const timed = [lap(2000, 720), lap(480, 120), lap(150, 60), lap(500, 120), lap(150, 60), lap(490, 121), lap(150, 60), lap(495, 120)];
    assertEquals(said(timed), '⏱️ 4 × 2 min · 4:05/km average');
  });
  Deno.test('laps that are not a session say nothing', () => {
    assertEquals(said(null), null);
    assertEquals(said([lap(10000, 3600)]), null);
    assertEquals(said(Array.from({ length: 10 }, (_, i) => lap(1000, 330 + i))), null);           // the watch's own km laps
    assertEquals(said([300, 420, 300, 430, 300, 410].map((t) => lap(1000, t))), null);            // the same, with stops at the lights
    assertEquals(said(reps(800, [190, 192])), null);                                               // two is not a set
    assertEquals(said([lap(400, 90), lap(200, 90), lap(800, 190), lap(200, 90), lap(1200, 290)]), null); // a ladder
  });
  Deno.test('the same session is set against the last time, only when it was quicker', () => {
    const s = sessionOf(reps(800, [195, 193, 194, 192, 193, 190]))!;
    const last = (t: string) => ({ line: `🏅 x\n⏱️ 6 × 800 m · ${t} average · the last one fastest\n${CREDIT}`, startedAt: '2026-12-08T20:00:00Z' });
    assertEquals(sessionLine(s, last('3:20')), '⏱️ 6 × 800 m · 3:13 average · 7 s a rep quicker than on 9 Dec');
    assert(sessionLine(s, last('3:10')).endsWith('the last one fastest'));
  });
  Deno.test('a session takes the place of the quote', () => {
    const b = roadBlock({ days: null, raceName: null, moment: null, distance: '5 runs this month', week: null, streak: null, session: '⏱️ x' }, { t: 'q', a: 'a' });
    assertEquals(b, `⏱️ x\n🏃 5 runs this month\n${CREDIT}`);
  });
}
