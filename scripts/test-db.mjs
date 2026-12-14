// Row level security and trigger tests, run against a local stack:
//   supabase start && supabase db reset && node scripts/test-db.mjs
// Uses real Auth users and the REST API, the same path the browser takes.
import { createClient } from '@supabase/supabase-js';

const URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON = process.env.SUPABASE_ANON_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!ANON || !SERVICE) throw new Error('set SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY (see `supabase status`)');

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
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'test-password-1', email_confirm: true });
  if (error) throw error;
  const c = createClient(URL, ANON, opts);
  await c.auth.signInWithPassword({ email, password: 'test-password-1' });
  return { c, id: data.user.id };
}

const { data: cal } = await anon.from('calendar').select('*').eq('slug', 'goa-marathon').single();
ok(cal && cal.date === '2027-01-24', 'anon reads the calendar view');
const edition = cal.edition_id;

const { data: ordered } = await anon.from('calendar').select('slug, date, date_status').order('date', { ascending: true, nullsFirst: false });
const firstTba = ordered.findIndex((x) => x.date === null);
ok(firstTba > 0 && ordered.slice(firstTba).every((x) => x.date === null && x.date_status === 'tba'), 'TBA editions sort after every dated edition');


const { data: raceRow, error: claimedErr } = await anon.from('races').select('claimed_by').limit(1);
ok(claimedErr || !raceRow, 'anon cannot read races.claimed_by');

const a = await user('a');
const b = await user('b');

// Profiles
await a.c.from('profiles').insert({ user_id: a.id, display_name: 'Runner A', city: 'Pune', visibility: 'private' });
await b.c.from('profiles').insert({ user_id: b.id, display_name: 'Runner B', city: 'Mumbai', visibility: 'public' });
const { data: seenByAnon } = await anon.from('profiles').select('display_name');
ok(seenByAnon.length === 1 && seenByAnon[0].display_name === 'Runner B', 'anon sees only public profiles');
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

console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
