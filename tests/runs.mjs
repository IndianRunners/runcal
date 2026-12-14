// Daily runs: visibility, joining, who's coming, spam guards and the
// private calendar feed. Run against a local stack after tests/db.mjs:
//   supabase db reset && node tests/runs.mjs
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
  const email = `${tag}-${Date.now()}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'test-password-1', email_confirm: true });
  if (error) throw error;
  const c = createClient(URL, ANON, opts);
  await c.auth.signInWithPassword({ email, password: 'test-password-1' });
  if (name) await c.from('profiles').upsert({ user_id: data.user.id, display_name: name, city: 'Pune' });
  return { c, id: data.user.id };
}

const inDays = (d, h = 6) => { const t = new Date(); t.setUTCDate(t.getUTCDate() + d); t.setUTCHours(h - 5, 30 - 30, 0, 0); return t.toISOString(); };

const host = await user('host', 'Meera Rao');
const ann = await user('ann', 'Ann');
const bob = await user('bob');

// A private run: nobody else sees it.
let r = await host.c.from('runs').insert({ title: 'Easy recovery', starts_at: inDays(1), distance_km: 6 }).select().single();
ok(!r.error && r.data.visibility === 'private', `runs are private by default ${r.error?.message || ''}`);
const priv = r.data;
r = await anon.from('runs').select('id').eq('id', priv.id);
ok(r.data.length === 0, 'anon cannot see a private run');
r = await ann.c.from('runs').select('id').eq('id', priv.id);
ok(r.data.length === 0, 'another runner cannot see a private run');
r = await ann.c.from('run_joins').insert({ run_id: priv.id });
ok(!!r.error, 'nobody can join a private run');

// An open weekly group run.
r = await host.c.from('runs').insert({
  title: 'Saturday long run', starts_at: inDays(2), duration_min: 120, repeats_weekly: true,
  city: 'Pune', meeting_point: 'Vetal Tekdi, Law College Road gate', distance_km: 18,
  pace_from_s: 360, pace_to_s: 420, visibility: 'open', capacity: 2,
  map_url: 'https://maps.app.goo.gl/abc123',
}).select().single();
ok(!r.error, `a host opens a weekly group run ${r.error?.message || ''}`);
const open = r.data;

r = await host.c.from('runs').insert({ title: 'Open with no place', starts_at: inDays(3), visibility: 'open' });
ok(!!r.error, 'an open run needs a meeting point');
r = await host.c.from('runs').insert({ title: 'Buy shoes at cheap-shoes.xyz', starts_at: inDays(3) });
ok(!!r.error, 'links in the title are refused');
r = await host.c.from('runs').insert({ title: 'Map spam', starts_at: inDays(3), map_url: 'https://evil.example/maps' });
ok(!!r.error, 'map links must point at a map');
r = await host.c.from('runs').update({ joined: 99 }).eq('id', open.id);
ok(!!r.error, 'hosts cannot write the joined count');

r = await anon.from('open_runs').select('*').eq('id', open.id).single();
ok(r.data && r.data.joined === 0 && r.data.meeting_point.startsWith('Vetal'), 'anon sees an open run with its public meeting point');
ok(r.data && !('host_id' in r.data), 'the open list does not expose who hosts');

r = await anon.rpc('run_people', { p_run: open.id });
ok(!r.error && r.data.length === 0, 'anon gets no names for an open run');

r = await host.c.from('run_joins').insert({ run_id: open.id });
ok(!!r.error, 'a host cannot join their own run');
r = await ann.c.from('run_joins').insert({ run_id: open.id });
ok(!r.error, `a runner joins an open run ${r.error?.message || ''}`);
r = await bob.c.from('run_joins').insert({ run_id: open.id });
ok(!r.error, 'a second runner joins');
const carl = await user('carl');
r = await carl.c.from('run_joins').insert({ run_id: open.id });
ok(/full/.test(r.error?.message || ''), 'capacity is enforced');

r = await anon.from('open_runs').select('joined').eq('id', open.id).single();
ok(r.data.joined === 2, `the count is the real number of joins (${r.data.joined})`);

r = await ann.c.rpc('run_people', { p_run: open.id });
ok(JSON.stringify(r.data) === JSON.stringify([
  { name: 'Meera', is_host: true }, { name: 'Ann', is_host: false }, { name: 'Runner', is_host: false },
]), `a joiner sees first names only ${JSON.stringify(r.data)}`);
r = await carl.c.rpc('run_people', { p_run: open.id });
ok(r.data.length === 0, 'a runner who has not joined sees no names');

r = await anon.rpc('run_host_name', { p_run: open.id });
ok(r.data === null, 'the host name stays hidden while their profile is private');
await host.c.from('profiles').update({ visibility: 'public' }).eq('user_id', host.id);
r = await anon.rpc('run_host_name', { p_run: open.id });
ok(r.data === 'Meera', 'the host first name shows once their profile is public');

r = await ann.c.from('run_joins').select('user_id').eq('run_id', open.id);
ok(r.data.length === 1 && r.data[0].user_id === ann.id, 'a joiner sees only their own join row');
r = await host.c.from('run_joins').select('user_id').eq('run_id', open.id);
ok(r.data.length === 2, 'the host sees who joined');
r = await host.c.from('run_joins').delete().eq('run_id', open.id).eq('user_id', bob.id);
ok(!r.error, 'the host can remove a runner');
r = await anon.from('open_runs').select('joined').eq('id', open.id).single();
ok(r.data.joined === 1, 'removing a runner lowers the count');

// Switching an open run back to private keeps joiners in, hides it from others.
await host.c.from('runs').update({ visibility: 'private' }).eq('id', open.id);
r = await ann.c.from('runs').select('id').eq('id', open.id);
ok(r.data.length === 1, 'a joiner still sees a run that went private');
r = await carl.c.from('runs').select('id').eq('id', open.id);
ok(r.data.length === 0, 'others lose sight of it');
await host.c.from('runs').update({ visibility: 'open' }).eq('id', open.id);

// Weekly runs roll forward; a past one-off drops off the open list.
// New runs must start from today on, so move this one back after creating it.
const { data: past } = await admin.from('runs').insert({
  host_id: host.id, title: 'Last week tempo', starts_at: inDays(1), visibility: 'open',
  meeting_point: 'Kalyani Nagar jogging track', repeats_weekly: true,
}).select().single();
await admin.from('runs').update({ starts_at: inDays(-8) }).eq('id', past.id);
r = await anon.from('open_runs').select('next_at').eq('id', past.id).single();
ok(r.data && new Date(r.data.next_at) > new Date() && (new Date(r.data.next_at) - new Date(inDays(-8))) % (7 * 864e5) === 0,
  `a weekly run shows its next date ${r.data?.next_at}`);
await admin.from('runs').update({ repeats_weekly: false }).eq('id', past.id);
r = await anon.from('open_runs').select('id').eq('id', past.id);
ok(r.data.length === 0, 'a one-off run that is over leaves the open list');

// Calendar feed.
r = await anon.rpc('my_calendar_token');
ok(!!r.error, 'anon has no calendar token');
const { data: token } = await ann.c.rpc('my_calendar_token');
ok(/^[0-9a-f-]{36}$/.test(token), 'a runner gets a calendar token');
const { data: again } = await ann.c.rpc('my_calendar_token');
ok(again === token, 'the token is stable');
await ann.c.from('runs').insert({ title: 'Solo easy, 5k', starts_at: inDays(4), distance_km: 5 });

const feedUrl = `${URL}/rest/v1/rpc/run_feed?token=${token}&apikey=${ANON}`;
let res = await fetch(feedUrl, { headers: { Accept: '*/*' } });
let ics = await res.text();
ok(res.ok && /text\/calendar/.test(res.headers.get('content-type') || ''), `the feed is served as text/calendar (${res.status} ${res.headers.get('content-type')})`);
ok(ics.startsWith('BEGIN:VCALENDAR') && ics.includes('END:VCALENDAR'), 'the feed is an iCalendar file');
ok(ics.includes('SUMMARY:Saturday long run') && ics.includes('RRULE:FREQ=WEEKLY'), 'joined weekly runs repeat in the feed');
ok(ics.includes('SUMMARY:Solo easy\\, 5k'), 'the runner’s own private runs are in the feed, escaped');
ok(!ics.includes('Easy recovery'), 'someone else’s private run is not');
ok(ics.split('\r\n').every((l) => Buffer.byteLength(l) <= 75), 'lines are folded at 75 octets');
res = await fetch(feedUrl, { headers: { Accept: 'text/calendar' } });
ok(res.ok, 'calendar apps that ask for text/calendar get it');

const { data: fresh } = await ann.c.rpc('my_calendar_token', { p_reset: true });
res = await fetch(feedUrl);
ok(fresh !== token && !res.ok, 'resetting the link stops the old one');

r = await host.c.from('runs').update({ cancelled: true }).eq('id', open.id);
res = await fetch(`${URL}/rest/v1/rpc/run_feed?token=${fresh}&apikey=${ANON}`);
ics = await res.text();
ok(!ics.includes('Saturday long run'), 'a cancelled run leaves the feed');
r = await carl.c.from('run_joins').insert({ run_id: open.id });
ok(/cancelled/.test(r.error?.message || ''), 'nobody can join a cancelled run');

// Spam guard: ten new runs a day.
let limited = false;
for (let i = 0; i < 11; i++) {
  const x = await bob.c.from('runs').insert({ title: `Run ${i}`, starts_at: inDays(5) });
  if (x.error && /too many/.test(x.error.message)) limited = true;
}
ok(limited, 'runs are rate limited per runner');

// Runner pages: public only once the runner picks a handle.
r = await anon.rpc('runner_page', { p_handle: 'meera' });
ok(!r.error && r.data === null, 'no page exists before a handle is chosen');
r = await host.c.from('profiles').update({ handle: 'Me' }).eq('user_id', host.id);
ok(!!r.error, 'a handle is 3 to 20 lowercase letters, digits or underscores');
r = await host.c.from('profiles').update({ handle: 'admin' }).eq('user_id', host.id);
ok(!!r.error, 'reserved handles are refused');
r = await host.c.from('profiles').update({ handle: 'meera' }).eq('user_id', host.id);
ok(!r.error, `a runner picks a handle ${r.error?.message || ''}`);
r = await ann.c.from('profiles').update({ handle: 'meera' }).eq('user_id', ann.id);
ok(!!r.error, 'a handle belongs to one runner');
{
  const ed = (await admin.from('race_editions').select('id, distances, race_id').gte('date', new Date().toISOString().slice(0, 10)).limit(1).single()).data;
  await host.c.from('rsvps').insert({ user_id: host.id, edition_id: ed.id, distance: ed.distances[0] });
  const wk = (await host.c.from('runs').insert({ title: 'Sunday hills', starts_at: inDays(4), city: 'Pune', meeting_point: 'Vetal Tekdi gate', visibility: 'open' }).select().single()).data;
  r = await anon.rpc('runner_page', { p_handle: 'Meera' });
  const pg = r.data;
  ok(pg && pg.name === 'Meera Rao' && pg.city === 'Pune', 'anon reads the page by handle, any letter case');
  ok(pg && pg.races.length === 1 && pg.races[0].distance === ed.distances[0], 'the page lists the races the runner is going to');
  ok(pg && wk && pg.runs.some((x) => x.id === wk.id), 'and the open runs they host');
  ok(pg && !pg.runs.some((x) => x.id === priv.id), 'never a private run');
  ok(pg && !JSON.stringify(pg).includes(host.id), 'the page carries no user id');
  await host.c.from('profiles').update({ handle: null }).eq('user_id', host.id);
  r = await anon.rpc('runner_page', { p_handle: 'meera' });
  ok(r.data === null, 'clearing the handle takes the page down');
  await host.c.from('profiles').update({ handle: 'meera' }).eq('user_id', host.id);
}

// Deleting an account takes its runs and joins with it.
await host.c.rpc('delete_my_account');
r = await admin.from('runs').select('id').eq('host_id', host.id);
ok(r.data.length === 0, 'deleting an account removes the runs it hosted');
r = await admin.from('run_joins').select('run_id').eq('run_id', open.id);
ok(r.data.length === 0, 'and the joins on them');

for (const u of [ann, bob, carl]) await admin.auth.admin.deleteUser(u.id);
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
