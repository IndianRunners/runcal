// Row level security and trigger tests, run against a local stack:
//   supabase start && supabase db reset && node tests/db.mjs
// Uses real Auth users and the REST API, the same path the browser takes.
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';

const URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!ANON || !SERVICE) throw new Error('set SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (see `supabase status`)');

const DB = process.env.DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(URL, SERVICE, opts);
const anon = createClient(URL, ANON, opts);

let failed = 0;
const ok = (cond, msg) => {
  console.log(`${cond ? 'pass' : 'FAIL'}  ${msg}`);
  if (!cond) failed++;
};

async function user(tag) {
  const email = `${tag}-${Date.now()}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'test-password-1', email_confirm: true, app_metadata: { strava_athlete_id: 1 } });
  if (error) throw error;
  const c = createClient(URL, ANON, opts);
  await c.auth.signInWithPassword({ email, password: 'test-password-1' });
  return { c, id: data.user.id };
}

// Accounts are made only by the sign-in functions, through the admin API: a
// stranger cannot sign up with an email and password.
{
  const r = await createClient(URL, ANON, opts).auth.signUp({ email: `stranger-${Date.now()}@example.test`, password: 'test-password-1' });
  ok(!!r.error && !r.data?.user, `nobody signs up with an email and password (${r.error?.message})`);
  // The database refuses too, whatever the dashboard's sign-up switch says.
  const unmarked = await admin.auth.admin.createUser({ email: `unmarked-${Date.now()}@example.test`, password: 'test-password-1', email_confirm: true });
  ok(!!unmarked.error && !unmarked.data?.user, 'an account no sign-in function marked is refused by the database');
  const email = `link-${Date.now()}@example.test`;
  await admin.auth.admin.createUser({ email, email_confirm: true, app_metadata: { strava_athlete_id: 1 } });
  const { data: link } = await admin.auth.admin.generateLink({ type: 'magiclink', email });
  const v = await createClient(URL, ANON, opts).auth.verifyOtp({ token_hash: link?.properties?.hashed_token, type: 'magiclink' });
  ok(!v.error && !!v.data?.session, `the one-time link the sign-in functions hand out still signs a runner in ${v.error?.message || ''}`);
}

const { data: cal } = await anon.from('calendar').select('*').eq('slug', 'goa-marathon').single();
ok(cal && cal.date === '2027-01-24', 'anon reads the calendar view');
const edition = cal.edition_id;

const { data: ordered } = await anon.from('calendar').select('slug, date, date_status').order('date', { ascending: true, nullsFirst: false });
const firstTba = ordered.findIndex((x) => x.date === null);
ok(firstTba > 0 && ordered.slice(firstTba).every((x) => x.date === null && x.date_status === 'tba'), 'TBA editions sort after every dated edition');


const { data: timed, error: timedErr } = await anon.from('races').select('slug, timing_partner').eq('slug', 'tata-mumbai-marathon').single();
ok(!timedErr && timed.timing_partner === 'Sports Timing Solutions', `anon reads who timed a race (${timedErr?.message || timed?.timing_partner})`);
const { error: badTimer } = await admin.from('races').update({ timing_partner: 'x' }).eq('slug', 'tata-mumbai-marathon');
ok(badTimer, 'a one-letter timing company is refused');
const { error: badLink } = await admin.from('races').update({ official_url: 'javascript:alert(1)' }).eq('slug', 'tata-mumbai-marathon');
ok(badLink, 'a race link that is not a web address is refused');
const { error: badResults } = await admin.from('race_editions').update({ results_url: 'data:text/html,x' }).eq('id', edition);
ok(badResults, 'a results link that is not a web address is refused');

const { data: raceRow, error: claimedErr } = await anon.from('races').select('claimed_by').limit(1);
ok(claimedErr || !raceRow, 'anon cannot read races.claimed_by');

const a = await user('a');
const b = await user('b');

// Profiles
await a.c.from('profiles').insert({ user_id: a.id, display_name: 'Runner A', city: 'Pune', visibility: 'private' });
await b.c.from('profiles').insert({ user_id: b.id, display_name: 'Runner B', city: 'Mumbai', visibility: 'public' });
const { data: seenByAnon, error: anonProfErr } = await anon.from('profiles').select('display_name');
ok(anonProfErr && !seenByAnon, 'anon cannot list profiles');
const { data: seenByA } = await a.c.from('profiles').select('display_name').neq('user_id', a.id);
ok(seenByA.length === 1 && seenByA[0].display_name === 'Runner B', 'signed in sees only public profiles of others');
const { data: ownA } = await a.c.from('profiles').select('display_name').eq('user_id', a.id);
ok(ownA.length === 1, 'a private profile is readable by its owner');
const { error: forge } = await b.c.from('profiles').update({ city: 'Delhi' }).eq('user_id', a.id).select();
const { data: stillA } = await a.c.from('profiles').select('city').eq('user_id', a.id).single();
ok(stillA.city === 'Pune', `B cannot edit A's profile${forge ? '' : ' (no rows matched)'}`);

// RSVPs and counts
let r = await a.c.from('rsvps').insert({ user_id: a.id, edition_id: edition, distance: '21.1K' });
ok(!r.error, 'A RSVPs for their own account');
r = await b.c.from('rsvps').insert({ user_id: a.id, edition_id: edition, distance: '10K' });
ok(!!r.error, 'B cannot RSVP as A');
r = await b.c.from('rsvps').insert({ user_id: b.id, edition_id: edition, distance: '99K' });
ok(!!r.error, 'an RSVP for a distance the edition does not offer is rejected');
r = await b.c.from('rsvps').insert({ user_id: b.id, edition_id: edition, distance: '10K' });
ok(!r.error, 'B RSVPs');

const { data: rsvpsAnon } = await anon.from('rsvps').select('*');
ok((rsvpsAnon || []).length === 0, 'anon sees no RSVP rows');
const { data: rsvpsB } = await b.c.from('rsvps').select('user_id');
ok(rsvpsB.length === 1 && rsvpsB[0].user_id === b.id, 'B sees only their own RSVP');

const counts = async () => {
  const { data } = await anon.from('edition_city_counts').select('city, going').eq('edition_id', edition);
  return Object.fromEntries(data.map((d) => [d.city, d.going]));
};
let c = await counts();
ok(c.Pune === 1 && c.Mumbai === 1, `city counts are public aggregates ${JSON.stringify(c)}`);
r = await anon.from('edition_city_counts').insert({ edition_id: edition, city: 'Fake', going: 500 });
ok(!!r.error, 'nobody can write counts directly');

await a.c.from('profiles').update({ city: 'Mumbai' }).eq('user_id', a.id);
c = await counts();
ok(c.Mumbai === 2 && !c.Pune, `moving city moves the count ${JSON.stringify(c)}`);
await a.c.from('rsvps').delete().eq('user_id', a.id).eq('edition_id', edition);
c = await counts();
ok(c.Mumbai === 1, `un-RSVP decrements ${JSON.stringify(c)}`);

// Follows
r = await a.c.from('follows').insert({ user_id: a.id, race_id: cal.race_id });
ok(!r.error, 'A follows a race');
r = await b.c.from('follows').insert({ user_id: a.id, race_id: cal.race_id });
ok(!!r.error, 'B cannot follow on behalf of A');
const { data: fB } = await b.c.from('follows').select('*');
ok(fB.length === 0, "B cannot see A's follows");
const { data: cal2 } = await anon.from('calendar').select('followers').eq('slug', 'goa-marathon').single();
ok(cal2.followers === 1, 'public follower count is cached on the race');
r = await anon.rpc('send_deadline_reminders');
ok(!!r.error, 'anon cannot trigger the reminder run');

// Submissions and claims
r = await b.c.from('submissions').insert({ kind: 'claim', race_id: cal.race_id, payload: { role: 'Race director' } }).select().single();
ok(!r.error, 'B submits a claim');
const claimId = r.data.id;
r = await b.c.from('submissions').insert({ kind: 'new', status: 'approved', payload: { name: 'Self approved' } });
ok(!!r.error, 'a submission cannot be inserted pre-approved');
r = await b.c.rpc('approve_submission', { p_id: claimId });
ok(!!r.error, 'a non-admin cannot approve');
const { data: subsA } = await a.c.from('submissions').select('*');
ok(subsA.length === 0, "A cannot see B's submission");

await admin.from('admins').insert({ user_id: a.id });
r = await a.c.rpc('approve_submission', { p_id: claimId, p_note: 'checked' });
ok(!r.error, 'admin approves the claim');
const { data: cal3 } = await anon.from('calendar').select('verified').eq('slug', 'goa-marathon').single();
ok(cal3.verified === true, 'claimed race shows as verified');

r = await b.c.from('submissions').insert({ kind: 'new', payload: {
  name: 'Test City 10K', city: 'Nagpur', state: 'Maharashtra', date: '2027-05-02', distances: ['10K', '5K'],
  official_url: 'https://example.test', is_organiser: true } }).select().single();
r = await a.c.rpc('approve_submission', { p_id: r.data.id });
const { data: newRace } = await anon.from('calendar').select('slug, verified, distances').eq('slug', 'test-city-10k').single();
ok(newRace && newRace.verified && newRace.distances.length === 2, 'approved new race lands in the calendar, verified');

// Organiser corrections
r = await b.c.from('submissions').insert({ kind: 'update', race_id: cal.race_id, payload: { date: '2031-03-03', venue: 'Nowhere' } }).select().single();
const strayId = r.data?.id;
r = await a.c.rpc('approve_submission', { p_id: strayId });
ok(/no edition/.test(r.error?.message || ''), 'a correction that matches no edition is not approved');
const { data: stray } = await admin.from('submissions').select('status').eq('id', strayId).single();
ok(stray?.status === 'pending', 'and it stays pending');
r = await b.c.from('submissions').insert({ kind: 'update', race_id: cal.race_id, payload: { date: cal.date, results_url: 'https://example.test/results' } }).select().single();
r = await a.c.rpc('approve_submission', { p_id: r.data.id });
ok(!r.error, `a correction for a real edition is approved ${r.error?.message || ''}`);
execFileSync('psql', [DB, '-q', '-v', 'ON_ERROR_STOP=1', '-f', 'supabase/seed.sql'], { stdio: ['ignore', 'ignore', 'inherit'] });
const { data: kept } = await admin.from('race_editions').select('results_url, organiser_set, venue').eq('id', edition).single();
ok(kept?.results_url === 'https://example.test/results' && kept.organiser_set.includes('results_url'),
  `an approved correction survives a reload of the seed ${JSON.stringify(kept)}`);
ok(kept?.venue === cal.venue, 'fields the organiser did not touch still come from the seed');
execFileSync('psql', [DB, '-qc', `update public.race_editions set organiser_set = '{}' where id = '${edition}'`]);
execFileSync('psql', [DB, '-q', '-f', 'supabase/seed.sql'], { stdio: ['ignore', 'ignore', 'inherit'] });
await admin.from('submissions').delete().eq('id', strayId);

// City counts after an account is deleted: three in one city, one leaves.
{
  const trio = [await user('t1'), await user('t2'), await user('t3')];
  for (const t of trio) {
    await t.c.from('profiles').insert({ user_id: t.id, display_name: 'Trio', city: 'Nashik', visibility: 'private' });
    await t.c.from('rsvps').insert({ user_id: t.id, edition_id: edition, distance: cal.distances[0] });
  }
  let n = await counts();
  ok(n.Nashik === 3, `three going from one city ${JSON.stringify(n)}`);
  await trio[0].c.rpc('delete_my_account');
  n = await counts();
  ok(n.Nashik === 2, `one account deleted leaves the other two counted ${JSON.stringify(n)}`);
  await admin.auth.admin.deleteUser(trio[1].id);
  n = await counts();
  ok(n.Nashik === 1, `the same when an admin removes a user ${JSON.stringify(n)}`);
  await trio[2].c.rpc('delete_my_account');
}

// Strava sign-up: before an unmarked account is reused, whoever holds it is signed out.
{
  const squat = await user('squat');
  let q = await squat.c.rpc('strava_reset_sessions', { p_user: squat.id });
  ok(!!q.error, 'a signed-in runner cannot end sessions');
  q = await admin.rpc('strava_reset_sessions', { p_user: squat.id });
  ok(!q.error, `the server can ${q.error?.message || ''}`);
  const { data: s2 } = await squat.c.auth.getSession();
  const again = await squat.c.auth.refreshSession({ refresh_token: s2.session?.refresh_token || 'none' });
  ok(!!again.error, 'and the old session cannot be renewed');
  await admin.auth.admin.deleteUser(squat.id);
}

// Spam guards
r = await a.c.from('profiles').update({ display_name: 'Cheap pills www.spam.example' }).eq('user_id', a.id).select();
ok(!!r.error, 'a link in a display name is rejected');
let limited = false;
for (let i = 0; i < 6; i++) {
  const x = await b.c.from('submissions').insert({ kind: 'claim', race_id: cal.race_id, payload: { role: 'spam ' + i } });
  if (x.error && /too many/.test(x.error.message)) limited = true;
}
ok(limited, 'submissions are rate limited per account');
r = await anon.rpc('trap_hit', { p_user_agent: 'BadBot/1.0' });
ok(!r.error, 'the crawler trap logs a hit');
const { data: trapsAnon } = await anon.from('bot_traps').select('*');
ok(!trapsAnon || trapsAnon.length === 0, 'anon cannot read the trap log');
const { data: trapsAdmin } = await a.c.from('bot_traps').select('*');
ok(trapsAdmin?.[0]?.user_agent === 'BadBot/1.0', 'admin sees trapped user agents');
await admin.from('bot_traps').delete().neq('hits', -1);

// clean up the test race so the build does not pick it up
await admin.from('races').delete().eq('slug', 'test-city-10k');
await admin.from('follows').delete().eq('user_id', a.id);
await admin.from('races').update({ claimed_by: null }).eq('id', cal.race_id);
await admin.auth.admin.deleteUser(a.id);
r = await anon.rpc('delete_my_account');
ok(!!r.error, 'anon cannot call delete_my_account');
r = await b.c.rpc('delete_my_account');
ok(!r.error, `a user can delete their own account ${r.error?.message || ''}`);
const gone = await admin.auth.admin.getUserById(b.id);
ok(!gone.data?.user, 'the deleted auth user is gone');
const subsLeft = await admin.from('submissions').select('id').eq('submitted_by', b.id);
ok(!subsLeft.data?.length, 'their submissions are gone');
const c4 = await counts();
ok(Object.keys(c4).length === 0, `deleting accounts clears their counts ${JSON.stringify(c4)}`);

// COROS and Garmin rows are written by their functions only, and provider tokens
// never reach the page.
{
  const a = await user('prov-a'), b = await user('prov-b');
  await admin.from('coros_connections').insert({ user_id: b.id, coros_user_id: `sub-${b.id}` });
  let r = await a.c.from('coros_connections').upsert({ user_id: a.id, coros_user_id: `sub-${b.id}` }).select();
  ok(!!r.error, "a runner cannot claim another runner's COROS account");
  r = await a.c.from('coros_activities').insert({ user_id: a.id, label_id: 'fake', sport_type: 'Run', started_at: new Date().toISOString(), distance_m: 42195, moving_time_s: 7000 }).select();
  ok(!!r.error, 'nor add COROS runs by hand');
  r = await b.c.from('coros_connections').select('coros_name, connected_at, last_synced_at').maybeSingle();
  ok(!r.error && !!r.data, `a runner still reads their own COROS connection ${r.error?.message || ''}`);
  await admin.from('garmin_connections').insert({ user_id: a.id, display_name: 'A', access_token: 'secret-a', refresh_token: 'secret-r' });
  r = await a.c.from('garmin_connections').select('access_token, refresh_token');
  ok(!!r.error, "Garmin tokens never reach the page, not even the owner's");
  r = await a.c.from('garmin_connections').select('display_name, connected_at, last_synced_at').maybeSingle();
  ok(r.data?.display_name === 'A', `the page still reads the Garmin name and dates ${r.error?.message || ''}`);
}

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
