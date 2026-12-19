#!/usr/bin/env node
// The 8-hourly check on the races RunCal shows. It reports, as Markdown, what a
// person should look at: races whose date has passed with no next edition,
// dates still marked provisional, official sites that do not answer, dates and
// open entries an official page shows that RunCal does not, races Sports Timing
// Solutions has just timed, and how the list compares with the AIMS calendar.
// Read-only: a race is only ever changed by a person who has read the
// organiser's page.
//
//   node scripts/check-races.mjs            full check
//   node scripts/check-races.mjs --offline  skip the network
//   node scripts/check-races.mjs --issue    also keep the "Race watch" issue current
//                                           (GH_TOKEN, GITHUB_REPOSITORY)
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { plainText, futureDates, entriesOpen, stsEvents, sameRace } from '../lib/watch.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const flagship = new Set(read('flagship.json').slugs);
const rc = read('run-cities.json');
const cities = new Set([...rc.cities, ...rc.races_also]);
const all = read('races.json').races;
const races = all.filter((r) => flagship.has(r.slug) || cities.has(r.city));
const offline = process.argv.includes('--offline');
const today = new Date(Date.now() + 198e5).toISOString().slice(0, 10); // the day in India

const out = [`## Race data check, ${today}`, '', `${races.length} races shown.`, ''];
const section = (title, rows) => { if (rows.length) out.push(`### ${title}`, ...rows.map((r) => `- ${r}`), ''); };

const live = (e) => e.status !== 'completed' && e.status !== 'cancelled';
const next = (r) => r.editions.find((e) => live(e) && (e.date === null || e.date >= today));
section('Race day has passed and no next edition is listed',
  races.filter((r) => !next(r)).map((r) => `${r.name} (${r.official_url || 'no official site'})`));
section('Next date not announced',
  races.filter((r) => next(r) && next(r).date === null).map((r) => `${r.name} (${r.official_url || 'no official site'})`));
section('Date is provisional: confirm with the organiser',
  races.filter((r) => next(r)?.status === 'provisional').map((r) => `${r.name}, ${next(r).date}`));
section('Entries dates missing for a race in the next 90 days',
  races.filter((r) => { const e = next(r); return e?.date && e.date <= new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10) && !e.registration_closes; })
    .map((r) => `${r.name}, ${next(r).date}`));

const news = []; // what a page shows that RunCal does not: each new one is commented on the issue
if (!offline) {
  const get = (url) => fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RunCal check)' } });
  const look = async (r) => {
    try {
      const res = await get(r.official_url);
      if (res.status >= 400) return { dead: ![401, 403, 429].includes(res.status) && `${r.name}: ${res.status} from ${r.official_url}` };
      // shortcut: reads the served HTML only, so a page drawn by JavaScript shows nothing here.
      const text = plainText(await res.text()), e = next(r), known = new Set(r.editions.map((x) => x.date));
      const said = [];
      const dates = e?.date ? [] : futureDates(text, today).filter((d) => !known.has(d)).slice(0, 4);
      if (dates.length) said.push(`mentions ${dates.join(', ')}`);
      if (entriesOpen(text) && !(e?.registration_opens && e.registration_opens <= today)) said.push('says entries are open');
      return { news: said.length ? `${r.name}: the official page ${said.join(' and ')}. RunCal has ${e?.date ? `${e.date}, entries ${e.registration_opens ? `open ${e.registration_opens}` : 'not dated'}` : 'no date'}. ${r.official_url}` : null };
    } catch (err) { return { dead: `${r.name}: no answer from ${r.official_url} (${err.name})` }; }
  };
  const dead = [];
  const list = races.filter((r) => r.official_url);
  for (let i = 0; i < list.length; i += 6) {
    for (const x of await Promise.all(list.slice(i, i + 6).map(look))) { if (x.dead) dead.push(x.dead); if (x.news) news.push(x.news); }
  }
  section('Official site did not answer', dead);

  try {
    const sts = stsEvents(await (await get('https://sportstimingsolutions.in/')).text());
    for (const ev of sts) {
      const r = all.find((x) => sameRace(ev.name, x.name));
      if (!r) news.push(`${ev.name}: just timed by Sports Timing Solutions; no RunCal race has this name. ${ev.url}`);
      else if (r.timing_partner !== 'Sports Timing Solutions') news.push(`${r.name}: results for ${ev.name} are on Sports Timing Solutions; RunCal says timed by ${r.timing_partner || 'nobody yet'}. ${ev.url}`);
    }
  } catch (e) { out.push(`Sports Timing Solutions could not be read this time (${e.name}).`, ''); }
  section('Seen on official pages, not yet in RunCal', news);

  try {
    const aims = execFileSync(process.execPath, [fileURLToPath(new URL('./sync-aims.mjs', import.meta.url))], { encoding: 'utf8', timeout: 240000 });
    out.push('### AIMS calendar, India', '```', aims.trim(), '```', '');
  } catch (e) { out.push('### AIMS calendar, India', `Could not be read this time (${String(e.message).split('\n')[0]}).`, ''); }
}
const report = out.join('\n');
console.log(report);

// One open issue, "Race watch", holds the latest report. Each finding it did
// not already show gets a comment, so whoever watches the repository hears of it.
if (process.argv.includes('--issue')) {
  const gh = async (path, method = 'GET', body) => {
    const res = await fetch(`https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}${path}`, {
      method, body: body && JSON.stringify(body),
      headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: 'application/vnd.github+json' },
    });
    if (!res.ok) throw new Error(`GitHub ${method} ${path}: ${res.status}`);
    return res.json();
  };
  const body = `${report.slice(0, 60000)}\n\n_Updated by the Race update workflow. A race changes only in a pull request after someone reads the organiser's page._`;
  const open = await gh('/issues?state=open&creator=github-actions%5Bbot%5D&per_page=100');
  const issue = open.find((i) => i.title === 'Race watch' && !i.pull_request);
  if (!issue) await gh('/issues', 'POST', { title: 'Race watch', body });
  else {
    // A page that times out once must not bring the same finding back as new.
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const said = [issue.body || '', ...(await gh(`/issues/${issue.number}/comments?since=${since}&per_page=100`)).map((c) => c.body)].join('\n');
    const fresh = news.filter((n) => !said.includes(n));
    if (fresh.length) await gh(`/issues/${issue.number}/comments`, 'POST', { body: fresh.map((n) => `- ${n}`).join('\n') });
    await gh(`/issues/${issue.number}`, 'PATCH', { body });
  }
}
