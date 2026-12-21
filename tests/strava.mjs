// Strava, part one: only the owning runner can read their Strava rows, the
// tokens are readable by nobody in the browser, and a race is only ever
// matched as a suggestion.
//   supabase db reset && node tests/strava.mjs
import { createClient } from '@supabase/supabase-js';

const URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!ANON || !SERVICE) throw new Error('set SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (see `supabase status`)');

const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SERVICE, opts);
const anon = createClient(URL, ANON, opts);

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'pass' : 'FAIL'}  ${msg}`); if (!cond) failed++; };

async function user(tag, name) {
  const email = `${tag}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'test-password-1', email_confirm: true, app_metadata: { strava_athlete_id: 1 } });
  if (error) throw error;
  const c = createClient(URL, ANON, opts);
  const { error: signInError } = await c.auth.signInWithPassword({ email, password: 'test-password-1' });
  if (signInError) throw signInError;
  if (name) await c.from('profiles').upsert({ user_id: data.user.id, display_name: name, city: 'Pune' });
  return { c, id: data.user.id };
}

// Distance labels in the data.
const label = async (l) => (await admin.rpc('distance_label_m', { label: l })).data;
ok((await label('10K')) === 10000, '10K is 10,000 m');
ok((await label('Half Marathon')) === 21097.5, 'Half Marathon is 21,097.5 m');
ok((await label('42.195 km')) === 42195, '42.195 km is 42,195 m');
ok((await label('Fun run')) === null, 'an unknown label matches nothing');

// A race both runners have said they are going to.
const slug = `strava-test-${Date.now()}`;
const race = await admin.from('races').insert({ slug, name: 'Strava Test Half', city: 'Pune', state: 'Maharashtra' }).select().single();
if (race.error) throw race.error;
const edition = await admin.from('race_editions')
  .insert({ race_id: race.data.id, date: '2026-11-08', distances: ['Half Marathon', '10K'] })
  .select().single();
if (edition.error) throw edition.error;

const meera = await user('meera', 'Meera Rao');
const raj = await user('raj', 'Raj');

// Going, written by the server the way the app's own flow does it.
for (const u of [meera, raj]) {
  const r = await admin.from('rsvps').insert({ user_id: u.id, edition_id: edition.data.id, distance: 'Half Marathon' });
  if (r.error) throw r.error;
}

// What the server writes after a Strava pull, as the service role.
const activity = { user_id: meera.id, strava_activity_id: 900000001, sport_type: 'Run', name: 'Pune Half',
  started_at: '2026-11-08T00:30:00Z', distance_m: 21100, moving_time_s: 6900, splits: [{ km: 1, s: 330 }] };
let r = await admin.from('strava_connections').insert({ user_id: meera.id, athlete_id: 5550001, scope: 'read,activity:read' });
ok(!r.error, `the server can store a connection ${r.error?.message || ''}`);
r = await admin.from('strava_tokens').insert({ user_id: meera.id, access_token: 'access-1', refresh_token: 'refresh-1', expires_at: '2026-11-08T02:00:00Z' });
ok(!r.error, `the server can store tokens ${r.error?.message || ''}`);
r = await admin.from('strava_activities').insert(activity);
ok(!r.error, `the server can store an activity ${r.error?.message || ''}`);

// The privacy boundary.
r = await anon.from('strava_activities').select('strava_activity_id');
ok((r.data?.length || 0) === 0, 'anon reads no activities');
r = await anon.from('strava_connections').select('athlete_id');
ok((r.data?.length || 0) === 0, 'anon reads no connections');

r = await raj.c.from('strava_activities').select('strava_activity_id');
ok(r.data?.length === 0, 'another signed-in runner reads no activities of mine');
r = await raj.c.from('strava_connections').select('athlete_id');
ok(r.data?.length === 0, 'another signed-in runner reads no connection of mine');

r = await meera.c.from('strava_activities').select('strava_activity_id');
ok(r.data?.length === 1 && r.data[0].strava_activity_id === 900000001, 'the owner reads their own activity');
r = await meera.c.from('strava_connections').select('athlete_id');
ok(r.data?.length === 1, 'the owner reads their own connection');

// Tokens: nobody in the browser, not even the owner.
r = await meera.c.from('strava_tokens').select('access_token');
ok((r.data?.length || 0) === 0 && !!r.error, `the owner cannot read tokens from the browser ${r.error?.code || 'no error'}`);
r = await anon.from('strava_tokens').select('access_token');
ok((r.data?.length || 0) === 0, 'anon cannot read tokens');

// Nobody can write their own way around the server.
r = await meera.c.from('strava_activities').insert({ ...activity, strava_activity_id: 900000002 });
ok(!!r.error, 'the browser cannot insert activities');
r = await raj.c.from('strava_activities').update({ name: 'hijacked' }).eq('strava_activity_id', 900000001);
ok(!!r.error, 'another runner cannot update my activity');
r = await meera.c.from('strava_activities').update({ name: 'hijacked' }).eq('strava_activity_id', 900000001);
ok(!!r.error, 'the owner cannot edit an activity either, the server owns them');

// The suggestion, and only for the runner it belongs to.
r = await meera.c.rpc('strava_race_matches');
ok(!r.error && r.data?.length === 1, `the owner gets one suggestion ${r.error?.message || r.data?.length}`);
ok(r.data?.[0]?.slug === slug && r.data?.[0]?.ticked === false, 'the suggestion names the race and is not ticked');
r = await raj.c.rpc('strava_race_matches');
ok(!r.error && r.data?.length === 0, 'another runner gets no suggestion from my activity');

// Accepting it: the owner's own RSVP, never somebody else's, never automatic.
r = await raj.c.rpc('tick_race_off', { p_edition: edition.data.id, p_activity: 900000001 });
ok(r.data === false, 'another runner cannot tick my race off');
r = await meera.c.rpc('tick_race_off', { p_edition: edition.data.id, p_activity: 900000001 });
ok(r.data === true, `the owner can accept the suggestion ${r.error?.message || ''}`);
const ticked = await meera.c.from('rsvps').select('ran_at').eq('edition_id', edition.data.id).single();
ok(!!ticked.data?.ran_at, 'the race now records that it was run');
r = await meera.c.rpc('strava_race_matches');
ok(r.data?.[0]?.ticked === true, 'the suggestion shows as already ticked');

// A race nobody ran is never matched.
r = await meera.c.rpc('strava_race_matches', { p_tolerance: 0.0001 });
ok((r.data?.length || 0) === 0, 'a distance outside the tolerance matches nothing');

// The runner's own page data.
r = await meera.c.rpc('strava_my_recent');
ok(r.data?.length === 1 && Number(r.data[0].pace_s_per_km) > 0, 'the owner reads their own splits and pace');
r = await raj.c.rpc('strava_my_recent');
ok(r.data?.length === 0, 'another runner reads none of my runs');

// A ride on race day is not the race, and the runs list stays runs.
r = await admin.from('strava_activities').insert({ user_id: raj.id, strava_activity_id: 900000002, sport_type: 'Ride', name: 'Morning ride',
  started_at: '2026-11-08T01:00:00Z', distance_m: 21300, moving_time_s: 2900, elevation_m: 180 });
ok(!r.error, `the server can store a ride with its climbing ${r.error?.message || ''}`);
r = await raj.c.rpc('strava_race_matches');
ok(r.data?.length === 0, 'a ride of the race distance is not suggested');
r = await raj.c.rpc('tick_race_off', { p_edition: edition.data.id, p_activity: 900000002 });
ok(r.data === false, 'a ride cannot tick a race off');
r = await raj.c.rpc('strava_my_recent');
ok(r.data?.length === 0, 'a ride is not listed with the runs');

// His settings and goals: his own row only, and only shapes the function can read.
r = await meera.c.from('strava_connections').update({ prefs: { quotes: false, run: true }, goals: { run: { month_km: 150, week_count: 4 } } }).eq('user_id', meera.id).select('prefs, goals');
ok(!r.error && r.data?.[0]?.goals?.run?.month_km === 150 && r.data[0].prefs.quotes === false, `a runner saves his switches and goals ${r.error?.message || ''}`);
r = await meera.c.from('strava_connections').update({ prefs: { quotes: 'no' } }).eq('user_id', meera.id);
ok(!!r.error, 'a switch must be true or false');
r = await meera.c.from('strava_connections').update({ prefs: { anything: true } }).eq('user_id', meera.id);
ok(!!r.error, 'an unknown switch is refused');
r = await meera.c.from('strava_connections').update({ prefs: { sunrise: false } }).eq('user_id', meera.id);
ok(!r.error, `the sunrise switch saves ${r.error?.message || ''}`);
r = await meera.c.from('strava_connections').update({ goals: { run: { month_km: -5 } } }).eq('user_id', meera.id);
ok(!!r.error, 'a goal must be positive');
r = await meera.c.from('strava_connections').update({ goals: { rowing: { month_km: 10 } } }).eq('user_id', meera.id);
ok(!!r.error, 'a goal for another sport is refused');
r = await meera.c.from('strava_connections').update({ goals: { run: { month_km: 1e9 } } }).eq('user_id', meera.id);
ok(!!r.error, 'a goal of absurd size is refused');
r = await meera.c.from('strava_connections').update({ prefs: { quote_kind: 'calm' }, goals: { ride: { quarter_km: 1200 } } }).eq('user_id', meera.id).select('prefs');
ok(!r.error && r.data?.[0]?.prefs?.quote_kind === 'calm', `a quote kind and a quarter goal are kept ${r.error?.message || ''}`);
r = await meera.c.from('strava_connections').update({ prefs: { quote_kind: 'angry' } }).eq('user_id', meera.id);
ok(!!r.error, 'an unknown quote kind is refused');
r = await meera.c.from('strava_connections').update({ athlete_id: 1 }).eq('user_id', meera.id);
ok(!!r.error, 'the athlete id still cannot be changed by the runner');
r = await raj.c.from('strava_connections').update({ goals: {} }).eq('user_id', meera.id).select('user_id');
ok(!r.data?.length, 'another runner cannot touch my goals');

// Swims, multisport, gear, race goals and plan length.
r = await meera.c.from('strava_connections').update({ prefs: { swim: true, multisport: true, gear: false, weather: false, race_goal: 'hm:150', plan_weeks: 20 }, goals: { swim: { week_h: 3 } } }).eq('user_id', meera.id).select('prefs, goals');
ok(!r.error && r.data?.[0]?.prefs?.plan_weeks === 20 && r.data[0].goals.swim.week_h === 3, `swim goals, hours and the new switches are kept ${r.error?.message || ''}`);
r = await meera.c.from('strava_connections').update({ prefs: { pb: false, milestone: false } }).eq('user_id', meera.id).select('prefs');
ok(!r.error && r.data?.[0]?.prefs?.pb === false && r.data[0].prefs.milestone === false, `PBs and milestones have their own switches ${r.error?.message || ''}`);
r = await meera.c.from('strava_connections').update({ prefs: { explore: false, art: true } }).eq('user_id', meera.id).select('prefs');
ok(!r.error && r.data?.[0]?.prefs?.explore === false && r.data[0].prefs.art === true, `squares and text art have their own switches ${r.error?.message || ''}`);
r = await meera.c.from('strava_connections').update({ prefs: { aqi: false } }).eq('user_id', meera.id).select('prefs');
ok(!r.error && r.data?.[0]?.prefs?.aqi === false, `air quality has its own switch ${r.error?.message || ''}`);
r = await meera.c.from('strava_connections').update({ prefs: { aqi: 'off' } }).eq('user_id', meera.id);
ok(!!r.error, 'and it is a yes or no');
r = await meera.c.from('strava_connections').update({ prefs: { plans: true, plan_days: [2, 4, 7], plan_long: 7 } }).eq('user_id', meera.id).select('prefs');
ok(!r.error && r.data?.[0]?.prefs?.plan_long === 7, `training plans save their days ${r.error?.message || ''}`);
for (const bad of [{ plan_days: [0, 3] }, { plan_days: 'mon' }, { plan_long: 8 }, { plans: 'yes' }]) {
  r = await meera.c.from('strava_connections').update({ prefs: bad }).eq('user_id', meera.id);
  ok(!!r.error, `a bad plan setting is refused ${JSON.stringify(bad)}`);
}
r = await meera.c.from('strava_connections').update({ prefs: { race_goal: 'sub1' } }).eq('user_id', meera.id);
ok(!!r.error, 'an unknown race goal is refused');
r = await meera.c.from('strava_connections').update({ prefs: { race_goal: 'tri:fun' } }).eq('user_id', meera.id).select('prefs');
ok(!r.error && r.data?.[0]?.prefs?.race_goal === 'tri:fun', 'a triathlon to finish is a goal');
r = await meera.c.from('strava_connections').update({ prefs: { race_goal: 'tri:120' } }).eq('user_id', meera.id);
ok(!!r.error, 'a triathlon time goal is refused');
r = await meera.c.from('strava_connections').update({ prefs: { race_goal: '10k:fun' } }).eq('user_id', meera.id);
ok(!r.error, 'a 10K for fun is a goal');
r = await meera.c.from('strava_connections').update({ prefs: { plan_weeks: 13 } }).eq('user_id', meera.id);
ok(!!r.error, 'a plan length off the list is refused');
r = await meera.c.from('strava_connections').update({ gear_limits: { g123: 700 } }).eq('user_id', meera.id).select('gear_limits');
ok(!r.error && r.data?.[0]?.gear_limits?.g123 === 700, `a shoe limit is kept ${r.error?.message || ''}`);
r = await meera.c.from('strava_connections').update({ gear_limits: { g123: 50 } }).eq('user_id', meera.id);
ok(!!r.error, 'a shoe limit under 100 km is refused');
r = await meera.c.from('strava_connections').update({ gear: [{ id: 'x', km: 1 }] }).eq('user_id', meera.id);
ok(!!r.error, 'the gear list is written by the function, not the runner');

// intervals.icu: the key is the function's to read, never a browser's.
await admin.from('intervals_links').insert({ user_id: meera.id, athlete_id: 'i12345', api_key: 'abcdEFGH1234' });
r = await meera.c.from('intervals_links').select('athlete_id');
ok(r.data?.[0]?.athlete_id === 'i12345', 'he can see that intervals.icu is linked');
r = await meera.c.from('intervals_links').select('api_key');
ok(!!r.error, 'his own browser cannot read the key back');
r = await raj.c.from('intervals_links').select('athlete_id');
ok(!r.data?.length, 'another runner sees no link');
r = await meera.c.from('intervals_links').insert({ user_id: meera.id, athlete_id: 'i1', api_key: 'abcdEFGH1234' });
ok(!!r.error, 'a key is only stored through the function');
r = await meera.c.from('intervals_links').delete().eq('user_id', meera.id).select('user_id');
ok(r.data?.length === 1, 'he can unlink it');

// A triathlon carries its legs; nonsense legs are refused.
r = await admin.from('races').update({ discipline: 'triathlon', legs: [{ sport: 'swim', km: 1.9 }, { sport: 'bike', km: 90 }, { sport: 'run', km: 21.1 }] }).eq('slug', slug).select('discipline');
ok(r.data?.[0]?.discipline === 'triathlon', `a race can be a triathlon with legs ${r.error?.message || ''}`);
r = await anon.from('races').select('discipline, legs').eq('slug', slug);
ok(r.data?.[0]?.legs?.length === 3, 'anyone can read the legs');
r = await admin.from('races').update({ legs: [{ sport: 'row', km: 2 }, { sport: 'run', km: 5 }] }).eq('slug', slug);
ok(!!r.error, 'a leg of an unknown sport is refused');
r = await admin.from('races').update({ discipline: 'ironman' }).eq('slug', slug);
ok(!!r.error, 'an unknown discipline is refused');

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
