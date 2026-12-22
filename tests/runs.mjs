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
// "Upcoming" is by the day in India, as the database counts it, not the UTC day.
const todayIST = new Date(Date.now() + 198e5).toISOString().slice(0, 10);

let failed = 0;
const ok = (cond, msg) => { console.log(`${cond ? 'pass' : 'FAIL'}  ${msg}`); if (!cond) failed++; };

async function user(tag, name) {
  const email = `${tag}-${Date.now()}@example.test`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'test-password-1', email_confirm: true, app_metadata: { strava_athlete_id: 1 } });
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
r = await anon.from('runs').select('id, host_id');
ok(!!r.error, 'visitors cannot read the runs table, so not who hosts');
r = await ann.c.from('runs').select('id').eq('id', priv.id);
ok(r.data.length === 0, 'another runner cannot see a private run');
r = await ann.c.from('run_joins').insert({ run_id: priv.id });
ok(!!r.error, 'nobody can join a private run');
for (const bad of ['https://google.evil.io/maps/x', 'https://maps.google.com.evil.io/', 'https://www.google.com.evil.io/maps']) {
  r = await host.c.from('runs').update({ map_url: bad }).eq('id', priv.id).select();
  ok(!!r.error, `a map link off Google's own domain is refused (${bad})`);
}
r = await host.c.from('runs').update({ map_url: 'https://maps.app.goo.gl/abc' }).eq('id', priv.id).select();
ok(!r.error, `a Google Maps share link still saves ${r.error?.message || ''}`);

// Hosting an open run needs Strava connected and an Instagram name; a private run needs neither.
r = await host.c.from('runs').insert({ title: 'Too soon', starts_at: inDays(2), city: 'Pune', meeting_point: 'Gate', visibility: 'open' });
ok(/host_needs_strava_instagram/.test(r.error?.message || ''), `an open run needs the host's Strava and Instagram ${r.error?.message || ''}`);
r = await host.c.from('runs').update({ visibility: 'open', city: 'Pune', meeting_point: 'Gate' }).eq('id', priv.id).select();
ok(!!r.error, 'nor can a private run be opened without them');
await admin.from('strava_connections').insert({ user_id: host.id, athlete_id: 70000000 + Math.floor(Math.random() * 1e6), scope: 'read' });
r = await host.c.from('profiles').update({ instagram: 'Meera Runs!' }).eq('user_id', host.id).select();
ok(!!r.error, 'an Instagram name is letters, digits, dots and underscores only');
r = await host.c.from('profiles').update({ instagram: 'meera.runs' }).eq('user_id', host.id).select();
ok(!r.error, `an Instagram name saves ${r.error?.message || ''}`);

// An open weekly group run.
r = await host.c.from('runs').insert({
  title: 'Saturday long run', starts_at: inDays(2), duration_min: 120, repeats_weekly: true,
  city: 'Pune', meeting_point: 'Vetal Tekdi, Law College Road gate', distance_km: 18,
  pace_from_s: 360, pace_to_s: 420, visibility: 'open', capacity: 2,
  map_url: 'https://maps.app.goo.gl/abc123',
}).select().single();
ok(!r.error, `a host opens a weekly group run ${r.error?.message || ''}`);
const open = r.data;
r = await host.c.from('profiles').update({ instagram: null }).eq('user_id', host.id).select();
ok(/host_keeps_instagram/.test(r.error?.message || ''), `a host of an open run keeps their Instagram ${r.error?.message || ''}`);
r = await host.c.from('profiles').update({ instagram: 'meera_runs' }).eq('user_id', host.id).select();
ok(!r.error, 'but can change it to another name');
await host.c.from('profiles').update({ instagram: 'meera.runs' }).eq('user_id', host.id);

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

r = await bob.c.rpc('run_people', { p_run: open.id });
ok(r.data.map((p) => p.name).join() === 'Meera Rao,Runner', `a joiner is hidden until they tick Show me ${JSON.stringify(r.data)}`);
await ann.c.from('profiles').update({ show_me: true }).eq('user_id', ann.id);
r = await ann.c.rpc('run_people', { p_run: open.id });
ok(JSON.stringify(r.data.map((p) => [p.name, p.is_host, p.instagram, p.strava_id !== null])) === JSON.stringify([
  ['Meera Rao', true, 'meera.runs', true], ['Ann', false, null, false],
]), `a joiner sees names, Instagram and Strava of those who show ${JSON.stringify(r.data)}`);
await ann.c.from('profiles').update({ show_me: false }).eq('user_id', ann.id);
r = await bob.c.rpc('run_people', { p_run: open.id });
ok(r.data.length === 2 && !r.data.some((p) => p.name === 'Ann'), 'a runner who hides is left off the list');
r = await ann.c.rpc('run_people', { p_run: open.id });
ok(r.data.some((p) => p.name === 'Ann'), 'but still sees themselves');
await ann.c.from('profiles').update({ show_me: true }).eq('user_id', ann.id);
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
  host_id: host.id, title: 'Last week tempo', starts_at: inDays(1), visibility: 'open', city: 'Pune',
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
  const ed = (await admin.from('race_editions').select('id, distances, race_id').gte('date', todayIST).limit(1).single()).data;
  await host.c.from('rsvps').insert({ user_id: host.id, edition_id: ed.id, distance: ed.distances[0] });
  const wk = (await host.c.from('runs').insert({ title: 'Sunday hills', starts_at: inDays(4), city: 'Pune', meeting_point: 'Vetal Tekdi gate', visibility: 'open' }).select().single()).data;
  await host.c.from('profiles').update({ visibility: 'private' }).eq('user_id', host.id);
  r = await anon.rpc('runner_page', { p_handle: 'meera' });
  ok(r.data === null, 'a private profile has no page, handle or not');
  r = await host.c.rpc('runner_page', { p_handle: 'meera' });
  ok(r.data?.name === 'Meera Rao', 'the runner still sees their own page while private');
  await host.c.from('profiles').update({ visibility: 'public' }).eq('user_id', host.id);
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

// Open runs are hosted in the big running cities only. Private runs go anywhere.
r = await host.c.from('runs').insert({ title: 'Lake loop', starts_at: inDays(3), city: 'Nagpur', meeting_point: 'Futala lake gate', visibility: 'open' });
ok(/open runs/.test(r.error?.message || ''), 'an open run outside the listed cities is refused');
r = await host.c.from('runs').insert({ title: 'Lake loop', starts_at: inDays(3), city: 'Nagpur' });
ok(!r.error, 'a private run can be anywhere');

// Shakeouts: tied to a race, open only in the two weeks before race day.
const day = (d) => { const t = new Date(Date.now() + 198e5 + d * 864e5); return t.toISOString().slice(0, 10); };
const mkRace = async (tag, city, d, flagship = true) => {
  const slug = `shake-${tag}-${Date.now()}`;
  const race = (await admin.from('races').insert({ slug, name: `Shake ${tag}`, city, state: 'Ladakh', flagship }).select().single()).data;
  await admin.from('race_editions').insert({ race_id: race.id, date: day(d), distances: ['21.1K'] });
  return slug;
};
const soon = await mkRace('soon', 'Leh', 6);
const far = await mkRace('far', 'Leh', 40);
const shake = { title: 'Shakeout run', kind: 'shakeout', visibility: 'open', meeting_point: 'Main market gate', distance_km: 5 };
const local = await mkRace('local', 'Pune', 6, false);
r = await host.c.from('runs').insert({ ...shake, race_slug: local, starts_at: inDays(5) });
ok(/flagship/.test(r.error?.message || ''), 'a shakeout is for flagship races only');
r = await host.c.from('runs').insert({ ...shake, race_slug: far, starts_at: inDays(39) });
ok(/two weeks/.test(r.error?.message || ''), 'a shakeout cannot be hosted more than two weeks before race day');
r = await host.c.from('runs').insert({ ...shake, race_slug: soon, starts_at: inDays(8) });
ok(/two weeks before race day/.test(r.error?.message || ''), 'a shakeout cannot be after race day');
r = await host.c.from('runs').insert({ ...shake, race_slug: soon, starts_at: inDays(5), visibility: 'private' });
ok(!!r.error, 'a shakeout is always open');
r = await host.c.from('runs').insert({ title: 'No race', kind: 'shakeout', visibility: 'open', meeting_point: 'Gate', starts_at: inDays(5) });
ok(!!r.error, 'a shakeout needs a race');
r = await host.c.from('runs').insert({ ...shake, race_slug: soon, starts_at: inDays(5), city: 'Pune' }).select().single();
ok(!r.error && r.data.city === 'Leh', `a shakeout is hosted in the race city, whatever was sent ${r.error?.message || r.data.city}`);
const sk = r.data;
r = await anon.from('open_runs').select('kind, race_slug, volunteers').eq('id', sk.id).single();
ok(r.data?.kind === 'shakeout' && r.data.race_slug === soon, 'the open list says which race a shakeout is for');
r = await host.c.from('runs').update({ kind: 'run', race_slug: null }).eq('id', sk.id);
r = await admin.from('runs').select('kind').eq('id', sk.id).single();
ok(r.data.kind === 'shakeout', 'a shakeout stays a shakeout');

// Volunteers: counted apart, named to the host, and never fill the run.
await host.c.from('runs').update({ capacity: 2 }).eq('id', sk.id);
r = await ann.c.from('run_joins').insert({ run_id: sk.id, role: 'volunteer' });
ok(!r.error, `a runner signs up to help ${r.error?.message || ''}`);
r = await bob.c.from('run_joins').insert({ run_id: sk.id });
const dee = await user('dee');
r = await dee.c.from('run_joins').insert({ run_id: sk.id });
ok(!r.error, 'a volunteer does not take a runner place');
r = await carl.c.from('run_joins').insert({ run_id: sk.id });
ok(/full/.test(r.error?.message || ''), 'runner places still fill up');
r = await carl.c.from('run_joins').insert({ run_id: sk.id, role: 'volunteer' });
ok(!r.error, 'a full run still takes volunteers');
r = await carl.c.from('run_joins').insert({ run_id: sk.id, role: 'boss' });
ok(!!r.error, 'only runner or volunteer');
r = await anon.from('open_runs').select('joined, volunteers').eq('id', sk.id).single();
ok(r.data.joined === 4 && r.data.volunteers === 2, `counts are real: ${r.data.joined} joined, ${r.data.volunteers} helping`);
r = await host.c.rpc('run_roster', { p_run: sk.id });
ok(r.data.filter((p) => p.role === 'volunteer').length === 2, 'the host sees who is helping');
await ann.c.from('run_joins').delete().eq('run_id', sk.id).eq('user_id', ann.id);
r = await anon.from('open_runs').select('joined, volunteers').eq('id', sk.id).single();
ok(r.data.joined === 3 && r.data.volunteers === 1, 'leaving lowers both counts');
r = await host.c.from('runs').update({ volunteers: 50 }).eq('id', sk.id);
ok(!!r.error, 'hosts cannot write the volunteer count');
// Breakfast after the race: on race day only, and "coming alone" reaches the others.
r = await host.c.from('runs').insert({ ...shake, title: 'Breakfast', kind: 'breakfast', race_slug: soon, starts_at: inDays(5) });
ok(/race day/.test(r.error?.message || ''), 'breakfast is on race day, not before');
r = await host.c.from('runs').insert({ ...shake, title: 'Breakfast', kind: 'breakfast', distance_km: null, race_slug: soon, starts_at: `${day(6)}T04:30:00Z` }).select().single();
ok(!r.error && r.data.city === 'Leh', `breakfast is hosted in the race city ${r.error?.message || ''}`);
const eat = r.data;
await ann.c.from('profiles').update({ show_me: true }).eq('user_id', ann.id);
r = await ann.c.from('run_joins').insert({ run_id: eat.id, solo: true });
ok(!r.error, `a runner joins alone ${r.error?.message || ''}`);
r = await host.c.rpc('run_people', { p_run: eat.id });
ok(r.data?.find((p) => p.name === 'Ann')?.solo === true && r.data.find((p) => p.is_host)?.solo === false, 'the others see who comes alone');
await admin.from('races').delete().in('slug', [soon, far, local]);
r = await admin.from('runs').select('id').eq('id', sk.id);
ok(r.data.length === 0, 'removing a race removes its shakeouts');
await admin.auth.admin.deleteUser(dee.id);

// Hosted by, and attendance: only the host ticks who ran.
{
  let q = await host.c.from('runs').insert({ title: 'Club tempo', starts_at: inDays(2), city: 'Pune', meeting_point: 'University gate', visibility: 'open', hosted_by: 'Deccan Striders x Pune Roadrunners' }).select().single();
  ok(!q.error && q.data.hosted_by.startsWith('Deccan'), `a host names the clubs behind a run ${q.error?.message || ''}`);
  const club = q.data;
  q = await anon.from('open_runs').select('hosted_by').eq('id', club.id).single();
  ok(q.data?.hosted_by === 'Deccan Striders x Pune Roadrunners', 'the open list shows who hosts');
  q = await host.c.from('runs').update({ hosted_by: 'join at spam.com' }).eq('id', club.id);
  ok(!!q.error, 'no links in hosted by');
  await ann.c.from('run_joins').insert({ run_id: club.id, attended: true });
  q = await admin.from('run_joins').select('attended').eq('run_id', club.id).eq('user_id', ann.id).single();
  ok(q.data.attended === false, 'a runner cannot join already ticked');
  q = await ann.c.from('run_joins').update({ attended: true }).eq('run_id', club.id).eq('user_id', ann.id).select();
  ok((q.data || []).length === 0, 'a runner cannot tick themselves');
  q = await ann.c.rpc('run_roster', { p_run: club.id });
  ok((q.data || []).length === 0, 'only the host gets the roster');
  q = await host.c.rpc('run_roster', { p_run: club.id });
  ok(q.data?.length === 1 && q.data[0].name === 'Ann' && q.data[0].attended === false, 'the host sees the roster by first name');
  q = await host.c.from('run_joins').update({ attended: true }).eq('run_id', club.id).eq('user_id', ann.id).select();
  ok(!!q.error, 'nobody is ticked before the run has started');
  const hostHandle = `host_${String(Date.now()).slice(-6)}`;
  await host.c.from('profiles').update({ handle: hostHandle }).eq('user_id', host.id);
  q = await admin.from('runs').update({ starts_at: new Date(Date.now() - 30 * 60000).toISOString() }).eq('id', club.id);
  ok(!q.error, `the run starts ${q.error?.message || ''}`);
  q = await anon.rpc('runner_page', { p_handle: hostHandle });
  ok(q.data?.hosted === 0, `a hosted run does not count until somebody is ticked (${q.data?.hosted})`);
  q = await host.c.from('run_joins').update({ attended: true }).eq('run_id', club.id).eq('user_id', ann.id).select();
  ok(q.data?.length === 1, 'the host ticks who ran');
  q = await anon.rpc('runner_page', { p_handle: hostHandle });
  ok(q.data?.hosted === 1, `then it counts (${q.data?.hosted})`);
  q = await host.c.from('run_joins').update({ role: 'volunteer' }).eq('run_id', club.id).eq('user_id', ann.id);
  ok(!!q.error, 'the host can change nothing else on a join');
  await ann.c.from('profiles').update({ handle: `ann_${String(Date.now()).slice(-6)}`, visibility: 'public' }).eq('user_id', ann.id);
  const h = (await admin.from('profiles').select('handle').eq('user_id', ann.id).single()).data.handle;
  q = await anon.rpc('runner_page', { p_handle: h });
  ok(q.data?.ran_together === 1, `the runner page counts runs the host ticked (${q.data?.ran_together})`);

  // People you have run with: ticked together, shown by choice, reachable.
  q = await ann.c.rpc('run_met');
  ok(q.data?.length === 1 && q.data[0].instagram === 'meera.runs' && q.data[0].together === 1 && q.data[0].last_run === 'Club tempo', `a ticked runner finds the host again ${JSON.stringify(q.data)} ${q.error?.message || ''}`);
  ok(!Object.keys(q.data?.[0] || {}).some((k) => /user_id|email|city/.test(k)), 'with no id, email or city');
  await ann.c.from('profiles').update({ show_me: true, instagram: 'ann.runs' }).eq('user_id', ann.id);
  q = await host.c.rpc('run_met');
  ok(q.data?.some((p) => p.instagram === 'ann.runs'), 'and the host finds the runner');
  await ann.c.from('profiles').update({ show_me: false }).eq('user_id', ann.id);
  q = await host.c.rpc('run_met');
  ok(q.data?.length === 0, 'not once they stop showing themselves');
  await bob.c.from('run_joins').insert({ run_id: club.id });
  q = await bob.c.rpc('run_met');
  ok(q.data?.length === 0, 'joining without being ticked finds nobody');
  q = await anon.rpc('run_met');
  ok(!!q.error, 'visitors cannot ask');
}

// Rides and birthday runs are kinds of hosted outing; nothing else is.
{
  let q = await host.c.from('runs').insert({ title: 'Sunday long ride', kind: 'ride', starts_at: inDays(3), city: 'Pune', meeting_point: 'Pashan circle', visibility: 'open', distance_km: 80 }).select().single();
  ok(!q.error && q.data.kind === 'ride', `a ride can be hosted ${q.error?.message || ''}`);
  q = await anon.from('open_runs').select('kind').eq('id', q.data.id).single();
  ok(q.data?.kind === 'ride', 'the open list says it is a ride');
  q = await host.c.from('runs').insert({ title: 'My 30th birthday run', kind: 'birthday', starts_at: inDays(4), city: 'Pune', meeting_point: 'University gate', visibility: 'open', distance_km: 30 }).select().single();
  ok(!q.error && q.data.kind === 'birthday', `a birthday run can be hosted ${q.error?.message || ''}`);
  q = await host.c.from('runs').insert({ title: 'Swim', kind: 'swim', starts_at: inDays(4), city: 'Pune', meeting_point: 'Pool', visibility: 'open' });
  ok(!!q.error, 'no other kinds');
}

// Start times: nothing is posted as already started, nothing moves into the past.
{
  const soon = new Date(Date.now() - 2 * 3600e3).toISOString();
  let q = await host.c.from('runs').insert({ title: 'Already gone', starts_at: soon, city: 'Pune', meeting_point: 'Pashan circle', visibility: 'open' });
  ok(/start time/.test(q.error?.message || ''), `an open run cannot be posted as already started ${q.error?.message || ''}`);
  q = await host.c.from('runs').insert({ title: 'Movable', starts_at: inDays(5), city: 'Pune', meeting_point: 'Pashan circle', visibility: 'open' }).select().single();
  const mv = q.data;
  q = await host.c.from('runs').update({ starts_at: soon }).eq('id', mv.id).select();
  ok(/start time/.test(q.error?.message || ''), 'a run that has not started cannot be moved into the past');
  q = await host.c.from('runs').update({ starts_at: inDays(6) }).eq('id', mv.id).select();
  ok(!q.error && q.data?.length === 1, `it can still move to a later day ${q.error?.message || ''}`);
  q = await admin.from('runs').update({ starts_at: soon }).eq('id', mv.id).select();
  ok(!q.error && q.data?.length === 1, 'the server is not held to that');
  q = await host.c.from('runs').update({ title: 'Movable, renamed' }).eq('id', mv.id).select();
  ok(!q.error && q.data?.length === 1, `a run that has started can still be edited ${q.error?.message || ''}`);
}

// Deleting an account takes its runs and joins with it.
await host.c.rpc('delete_my_account');
r = await admin.from('runs').select('id').eq('host_id', host.id);
ok(r.data.length === 0, 'deleting an account removes the runs it hosted');
r = await admin.from('run_joins').select('run_id').eq('run_id', open.id);
ok(r.data.length === 0, 'and the joins on them');

// Who is going to a race: only people going see the names.
{
  const { data: ed } = await admin.from('race_editions').select('id').gte('date', todayIST).limit(1).single();
  await ann.c.from('rsvps').insert({ user_id: ann.id, edition_id: ed.id, distance: null });
  await bob.c.from('profiles').upsert({ user_id: bob.id, display_name: 'Bob Das', city: 'Mumbai', instagram: 'bob_runs' });
  await bob.c.from('rsvps').insert({ user_id: bob.id, edition_id: ed.id, distance: null });
  let q = await ann.c.rpc('race_people', { p_edition: ed.id });
  ok(!q.error && q.data.length === 1 && q.data[0].is_me, `others going are hidden until they tick Show me ${JSON.stringify(q.data)}`);
  await bob.c.from('profiles').update({ show_me: true }).eq('user_id', bob.id);
  q = await ann.c.rpc('race_people', { p_edition: ed.id });
  ok(!q.error && q.data.length === 2 && q.data[0].is_me && q.data[1].instagram === 'bob_runs', `a runner going sees who else is ${JSON.stringify(q.data)}`);
  q = await carl.c.rpc('race_people', { p_edition: ed.id });
  ok(!q.error && q.data.length === 0, 'someone not going sees nobody');
  q = await anon.rpc('race_people', { p_edition: ed.id });
  ok(!!q.error, 'visitors cannot ask at all');
  await bob.c.from('profiles').update({ show_me: false }).eq('user_id', bob.id);
  q = await ann.c.rpc('race_people', { p_edition: ed.id });
  ok(q.data.length === 1, 'a runner who hides is left off the race list');

  // At most 30 upcoming races each, so one account cannot read every going list.
  const { data: eds } = await admin.from('race_editions').select('id').gte('date', todayIST).limit(31);
  if (eds.length < 31) ok(false, `need 31 upcoming editions in the seed, have ${eds.length}`);
  else {
    await carl.c.from('profiles').upsert({ user_id: carl.id, display_name: 'Carl Pinto', city: 'Goa' });
    for (const e of eds.slice(0, 30)) await carl.c.from('rsvps').insert({ user_id: carl.id, edition_id: e.id, distance: null });
    q = await carl.c.from('rsvps').insert({ user_id: carl.id, edition_id: eds[30].id, distance: null });
    ok(q.error?.message.includes('too_many_rsvps'), `the 31st upcoming race is refused ${q.error?.message || ''}`);
    q = await carl.c.from('rsvps').upsert({ user_id: carl.id, edition_id: eds[0].id, distance: null }, { onConflict: 'user_id,edition_id' });
    ok(!q.error, `changing one of the 30 still works ${q.error?.message || ''}`);
    await carl.c.from('rsvps').delete().eq('user_id', carl.id).eq('edition_id', eds[0].id);
    q = await carl.c.from('rsvps').insert({ user_id: carl.id, edition_id: eds[30].id, distance: null });
    ok(!q.error, 'after removing one, another can be added');
    await carl.c.from('rsvps').delete().eq('user_id', carl.id);
  }

  // A birthday is read by its owner only, even on a public profile.
  q = await ann.c.from('profile_private').upsert({ user_id: ann.id, birthday: '1995-01-14', bday_goal: 'age' });
  ok(!q.error, `a birthday and goal save ${q.error?.message || ''}`);
  q = await ann.c.from('profile_private').upsert({ user_id: ann.id, birthday: '1995-01-14', bday_goal: 'fly' });
  ok(!!q.error, 'only the listed goals');
  await ann.c.from('profiles').update({ visibility: 'public' }).eq('user_id', ann.id);
  q = await bob.c.from('profile_private').select('*');
  ok(q.data.length === 0, 'nobody else reads a birthday');
  q = await anon.from('profile_private').select('*');
  ok(!!q.error || q.data.length === 0, 'nor do visitors');
}

// Run buddies: off until ticked, seen only by others in the same city who ticked it too.
{
  const pune = [await user('bud-a', 'Asha'), await user('bud-b', 'Bilal'), await user('bud-c', 'Chitra'), await user('bud-d', 'Dev')];
  const [asha, bilal, chitra, dev] = pune;
  const mumbai = await user('bud-m', 'Meher');
  await mumbai.c.from('profiles').update({ city: 'Mumbai' }).eq('user_id', mumbai.id);
  // Bilal can be reached on Instagram; Chitra and Meher through Strava; Dev through neither.
  for (const [u, insta] of [[asha, 'asha.runs'], [bilal, 'bilal.k']]) await u.c.from('profiles').update({ instagram: insta }).eq('user_id', u.id);
  let n = 8800000;
  for (const u of [chitra, mumbai]) await admin.from('strava_connections').insert({ user_id: u.id, athlete_id: n++, scope: 'read' });
  let q = await anon.rpc('run_buddies');
  ok(!!q.error, 'visitors cannot ask who is looking for a buddy');
  q = await asha.c.rpc('run_buddies');
  ok(!q.error && q.data.length === 0, `nobody is listed for someone who has not ticked it ${q.error?.message || ''}`);
  for (const u of [asha, bilal, chitra, dev, mumbai]) {
    const r = await u.c.from('profiles').update({ buddy: true }).eq('user_id', u.id).select('buddy').single();
    if (r.error || !r.data.buddy) throw new Error(`could not tick buddy: ${r.error?.message}`);
  }
  // Bilal runs about 5:00/km, Chitra about 6:30/km, mornings; Asha about 5:10/km.
  const ago = (d, h) => { const t = new Date(Date.now() - d * 86400000); t.setUTCHours(h, 0, 0, 0); return t.toISOString(); };
  const runs = (u, pace, h) => [1, 4, 8, 12].map((d, i) => ({ user_id: u.id, strava_activity_id: n * 10 + i + Math.floor(Math.random() * 1e6) * 100, sport_type: 'Run', name: 'Run', started_at: ago(d, h), distance_m: 8000, moving_time_s: pace * 8 }));
  for (const [u, p, h] of [[asha, 310, 1], [bilal, 300, 1], [chitra, 390, 1]]) {
    const r = await admin.from('strava_activities').insert(runs(u, p, h));
    if (r.error) throw r.error;
  }
  // Chitra and Asha are both going to the same race.
  const { data: ed } = await admin.from('race_editions').select('id, distances, races(name)').gte('date', todayIST).order('date').limit(1).single();
  for (const u of [asha, chitra]) {
    const r = await admin.from('rsvps').insert({ user_id: u.id, edition_id: ed.id, distance: ed.distances[0] ?? null });
    if (r.error) throw r.error;
  }

  q = await asha.c.rpc('run_buddies');
  const names = (q.data || []).map((b) => b.name);
  ok(!q.error && names.join() === 'Chitra,Bilal', `a shared race first, then the nearest pace; Mumbai and the unreachable left out (${names.join(', ')} ${q.error?.message || ''})`);
  const c = q.data.find((b) => b.name === 'Chitra'), b = q.data.find((b) => b.name === 'Bilal');
  ok(c?.same_race === ed.races.name && c.pace_s === 390 && Number(c.km_week) === 8 && c.usual === 'mornings' && c.strava_id > 0, `what a buddy sees: ${JSON.stringify(c)}`);
  ok(b?.instagram === 'bilal.k' && b.pace_s === 300 && b.same_race === null, `and the next: ${JSON.stringify(b)}`);
  ok(!Object.keys(q.data[0]).some((k) => /user_id|email|city/.test(k)), 'no ids, email or city in the list');
  q = await mumbai.c.rpc('run_buddies');
  ok(!q.error && q.data.length === 0, 'another city sees none of them');
  await bilal.c.from('profiles').update({ buddy: false }).eq('user_id', bilal.id);
  q = await asha.c.rpc('run_buddies');
  ok(!q.data.some((x) => x.name === 'Bilal'), 'unticking leaves the list');
  q = await bilal.c.rpc('run_buddies');
  ok(q.data.length === 0, 'and sees nobody either');
  // The placeholder city is no city.
  await asha.c.from('profiles').update({ city: 'India' }).eq('user_id', asha.id);
  q = await asha.c.rpc('run_buddies');
  ok(q.data.length === 0, 'no city, no buddies');
  for (const u of [...pune, mumbai]) await admin.auth.admin.deleteUser(u.id);
}

for (const u of [ann, bob, carl]) await admin.auth.admin.deleteUser(u.id);
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
