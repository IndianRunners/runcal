// End-to-end deadline follow, on the local stack:
//   email sign-in (magic link) -> follow a race -> daily job -> reminder email -> unsubscribe
//   supabase start && supabase db reset && node scripts/test-reminders.mjs
import { createClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';

const URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON = process.env.SUPABASE_ANON_KEY;
const MAILPIT = process.env.MAILPIT_URL || 'http://127.0.0.1:54324';
const DB = process.env.DB_URL || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const sql = (q) => execFileSync('psql', [DB, '-qtAc', q]).toString().trim();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let failed = 0;
const ok = (c, m) => { console.log(`${c ? 'pass' : 'FAIL'}  ${m}`); if (!c) failed++; };

async function waitForMail(to, match) {
  for (let i = 0; i < 30; i++) {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`).then((r) => r.json());
    const hit = res.messages?.find((m) => match.test(m.Subject));
    if (hit) return fetch(`${MAILPIT}/api/v1/message/${hit.ID}`).then((r) => r.json());
    await sleep(500);
  }
  return null;
}

const email = `runner-${Date.now()}@example.test`;
const opts = { auth: { persistSession: false, autoRefreshToken: false, flowType: 'implicit' } };
const client = createClient(URL, ANON, opts);

// 1. Email capture: the same call the race page makes.
const { error: otpErr } = await client.auth.signInWithOtp({
  email, options: { emailRedirectTo: 'http://127.0.0.1:3000/race/goa-marathon/?follow=1' } });
ok(!otpErr, `magic link requested ${otpErr?.message || ''}`);
const magic = await waitForMail(email, /.*/);
ok(!!magic, 'magic link email delivered');
const link = magic.Text.match(/https?:\/\/\S+verify\S+/)[0].replace(/&amp;/g, '&');
const res = await fetch(link, { redirect: 'manual' });
const loc = res.headers.get('location') || '';
const hash = new URLSearchParams(loc.split('#')[1] || '');
ok(loc.startsWith('http://127.0.0.1:3000/race/goa-marathon/') && hash.get('access_token'), 'link signs the runner in and returns to the race page');
await client.auth.setSession({ access_token: hash.get('access_token'), refresh_token: hash.get('refresh_token') });
const { data: { user } } = await client.auth.getUser();

// 2. Follow, as the race page does after sign-in.
const { data: race } = await client.from('calendar').select('race_id, registration_closes').eq('slug', 'goa-marathon').single();
const { error: fErr } = await client.from('follows').insert({ user_id: user.id, race_id: race.race_id });
ok(!fErr, `runner follows Goa Marathon (entries close ${race.registration_closes})`);

// 3. The daily job, on 12 Jan 2027 = three days before entries close.
sql(`update private.settings set value = 'mailpit' where key = 'provider';
     update private.settings set value = 'http://supabase_inbucket_runcal:8025/api/v1/send' where key = 'endpoint';
     update private.settings set value = 'http://127.0.0.1:3000' where key = 'site_url';`);
const sent = Number(sql(`select private.send_deadline_reminders('2027-01-12')`));
ok(sent >= 1, `job queued ${sent} reminder(s)`);
const reminder = await waitForMail(email, /entries close in 3 days/);
ok(!!reminder, `reminder delivered: "${reminder?.Subject}"`);
ok(/Friday, 15 Jan 2027/.test(reminder?.Text || ''), 'it names the closing date');
const again = Number(sql(`select private.send_deadline_reminders('2027-01-12')`));
ok(again === 0, 'running the job again sends nothing twice');
ok(Number(sql(`select private.send_deadline_reminders('2027-01-13')`)) === 0, 'nothing on a day with no deadline');

// 4. One-click unsubscribe from the email.
const token = reminder.Text.match(/unsubscribe\/\?t=([0-9a-f-]{36})/)[1];
const anon = createClient(URL, ANON, opts);
const { data: name } = await anon.rpc('unsubscribe', { p_token: token });
ok(name === 'Goa Marathon', 'unsubscribe link removes the follow');
const { data: left } = await client.from('follows').select('*');
ok(left.length === 0, 'no follows remain');

sql(`update private.settings set value = 'resend' where key = 'provider';
     update private.settings set value = 'https://api.resend.com/emails' where key = 'endpoint';
     update private.settings set value = 'https://runcal.link' where key = 'site_url';
     delete from auth.users where email = '${email}';`);
console.log(failed ? `\n${failed} failed` : '\nall passed');
process.exit(failed ? 1 : 0);
