#!/usr/bin/env node
// The 8-hourly check on the races RunCal shows. It reports, as Markdown, what a
// person should look at: races whose date has passed with no next edition,
// dates still marked provisional, official sites that do not answer, and how
// the list compares with the AIMS calendar. Read-only: a race is only ever
// changed by a person who has read the organiser's page.
//
//   node scripts/check-races.mjs            full check
//   node scripts/check-races.mjs --offline  skip the network
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const flagship = new Set(read('flagship.json').slugs);
const rc = read('run-cities.json');
const cities = new Set([...rc.cities, ...rc.races_also]);
const races = read('races.json').races.filter((r) => flagship.has(r.slug) || cities.has(r.city));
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

if (!offline) {
  const ping = async (r) => {
    try {
      const res = await fetch(r.official_url, { redirect: 'follow', signal: AbortSignal.timeout(15000), headers: { 'User-Agent': 'Mozilla/5.0 (compatible; RunCal check)' } });
      return res.status >= 400 && ![401, 403, 429].includes(res.status) ? `${r.name}: ${res.status} from ${r.official_url}` : null;
    } catch (e) { return `${r.name}: no answer from ${r.official_url} (${e.name})`; }
  };
  const dead = [];
  const list = races.filter((r) => r.official_url);
  for (let i = 0; i < list.length; i += 6) dead.push(...(await Promise.all(list.slice(i, i + 6).map(ping))).filter(Boolean));
  section('Official site did not answer', dead);

  try {
    const aims = execFileSync(process.execPath, [fileURLToPath(new URL('./sync-aims.mjs', import.meta.url))], { encoding: 'utf8', timeout: 240000 });
    out.push('### AIMS calendar, India', '```', aims.trim(), '```', '');
  } catch (e) { out.push('### AIMS calendar, India', `Could not be read this time (${String(e.message).split('\n')[0]}).`, ''); }
}
console.log(out.join('\n'));
