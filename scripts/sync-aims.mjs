#!/usr/bin/env node
// Compares India races on the AIMS calendar with data/races.json and prints a report.
// Read-only: it never writes to any file. Plain Node 22, no dependencies.
//
//   node scripts/sync-aims.mjs                 fetch the live calendar
//   node scripts/sync-aims.mjs --html <file>   parse a saved copy of calendar.html (the .ics files are still fetched)
//
// For each India entry it reads the race name, the AIMS race page URL, the distance
// codes (M marathon, H half, R other road distance, U ultra) and the event date. The
// date comes from the event's .ics file (DTSTART). Entries without an .ics are either
// a multi-day range ("9–12", taken from the month heading) or "tbc" (no date).

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const CALENDAR_URL = 'https://aims-worldrunning.org/calendar.html';
const COUNTRY = 'IND';
const UA = 'Mozilla/5.0';
const DELAY_MS = 300;
const RACES_FILE = fileURLToPath(new URL('../data/races.json', import.meta.url));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pad = (n) => String(n).padStart(2, '0');
const decode = (s) => s.replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/&#0?39;/g, "'").replace(/&quot;/g, '"');
const strip = (s) => decode(s.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

async function get(url) {
  const res = await fetch(url, { headers: { 'User-Agent': UA }, redirect: 'follow' });
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res.text();
}

// Calendar page -> [{ name, raceUrl, raceId, icsUrl, codes, month, dayText }]
export function parseCalendar(html) {
  const out = [];
  const marks = [];
  const re = /<h3 class="calendar-month-header">([^<]+)<\/h3>|<div class="calendar-item"/g;
  let m;
  let month = null;
  while ((m = re.exec(html))) {
    if (m[1]) month = m[1].trim();
    else marks.push({ at: m.index, month });
  }
  marks.forEach((mark, i) => {
    const end = i + 1 < marks.length ? marks[i + 1].at : mark.at + 4000;
    let block = html.slice(mark.at, end);
    const nextMonth = block.indexOf('calendar-month-header');
    if (nextMonth !== -1) block = block.slice(0, nextMonth);
    const cc = block.match(/<a class="calendar-country-code"[^>]*>\s*([A-Z]{3})\s*<\/a>/);
    if (!cc || cc[1] !== COUNTRY) return;
    const race = block.match(/<a href="([^"]*\/races\/(\d+)\.html)">([^<]+)<\/a>/);
    if (!race) return;
    const ics = block.match(/href="([^"]*\/events\/\d+\.ics)"/);
    const sup = block.match(/<p class="calendar-supinfo">([\s\S]*?)<\/p>/);
    const codes = sup ? (strip(sup[1].replace(/<span class="calendar-country-code">[\s\S]*?<\/span>/, '')).match(/^[A-Z](?:,[A-Z])*/) || [''])[0] : '';
    const dateDiv = block.match(/<div class="calendar-date[^"]*"[^>]*>([\s\S]*?)<\/div>/);
    out.push({
      name: decode(race[3]).trim(),
      raceUrl: race[1],
      raceId: race[2],
      icsUrl: ics ? ics[1] : null,
      codes: codes ? codes.split(',') : [],
      month: mark.month,
      dayText: dateDiv ? strip(dateDiv[1]) : '',
    });
  });
  return out;
}

export function icsDate(ics) {
  const m = ics.replace(/\r?\n[ \t]/g, '').match(/^DTSTART(?:;[^:\r\n]*)?:(\d{4})(\d{2})(\d{2})/m);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : null;
}

// "9–12" under "September 2027" -> { date: '2027-09-09', endDate: '2027-09-12' }
function headingDate(month, dayText) {
  const mm = (month || '').match(/^([A-Za-z]+)\s+(\d{4})$/);
  const dd = (dayText || '').match(/^(\d{1,2})(?:\s*[–-]\s*(\d{1,2}))?/);
  if (!mm || !dd || !MONTHS.includes(mm[1])) return { date: null, endDate: null };
  const ym = `${mm[2]}-${pad(MONTHS.indexOf(mm[1]) + 1)}`;
  return { date: `${ym}-${pad(dd[1])}`, endDate: dd[2] ? `${ym}-${pad(dd[2])}` : null };
}

const STOP = new Set(['the', 'and', 'powered', 'by', 'run', 'for', 'of']);
const ALIAS = { 'tata consultancy services': 'tcs' };
function nameKey(name) {
  let s = name.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');
  for (const [a, b] of Object.entries(ALIAS)) s = s.replace(a, b);
  return s.replace(/\(.*?\)/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter((w) => w && !STOP.has(w));
}
function sameName(a, b) {
  const x = nameKey(a);
  const y = nameKey(b);
  const [short, long] = x.length <= y.length ? [x, y] : [y, x];
  return short.length >= 2 && short.every((w) => long.includes(w));
}

function findRace(races, ev) {
  const byCert = races.find((r) => (r.certified || []).some((c) => c.body === 'AIMS' && new RegExp(`/races/${ev.raceId}\\.html`).test(c.source_url || '')));
  return byCert || races.find((r) => sameName(r.name, ev.name)) || null;
}

const daysApart = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400000;

async function main() {
  const args = process.argv.slice(2);
  const htmlAt = args.indexOf('--html');
  const today = new Date().toISOString().slice(0, 10);
  const html = htmlAt !== -1 ? readFileSync(args[htmlAt + 1], 'utf8') : await get(CALENDAR_URL);
  const events = parseCalendar(html);
  if (!events.length) throw new Error('No India entries found: the AIMS calendar markup may have changed.');

  for (const ev of events) {
    if (ev.icsUrl) {
      await sleep(DELAY_MS);
      try {
        ev.date = icsDate(await get(ev.icsUrl));
        ev.endDate = null;
        ev.dateFrom = '.ics';
      } catch (e) {
        ev.error = e.message;
      }
    }
    if (!ev.date) {
      Object.assign(ev, headingDate(ev.month, ev.dayText));
      ev.dateFrom = ev.date ? 'calendar heading' : 'tbc';
    }
  }

  const { races, verified_on: verifiedOn } = JSON.parse(readFileSync(RACES_FILE, 'utf8'));
  const missing = new Map();
  const differs = [];
  const unlisted = [];
  const failed = events.filter((e) => e.error);
  let matched = 0;

  for (const ev of events) {
    const race = findRace(races, ev);
    if (!race) {
      if (!missing.has(ev.raceId)) missing.set(ev.raceId, { ...ev, when: [] });
      missing.get(ev.raceId).when.push(ev.date ? (ev.endDate ? `${ev.date}..${ev.endDate}` : ev.date) : `tbc ${ev.month}`);
      continue;
    }
    matched += 1;
    if (!ev.date || (ev.endDate || ev.date) < today) continue;
    const dates = race.editions.map((e) => e.date).filter(Boolean);
    const hit = dates.some((d) => (ev.endDate ? d >= ev.date && d <= ev.endDate : d === ev.date));
    if (hit) continue;
    const near = dates.filter((d) => daysApart(d, ev.date) <= 90).sort((a, b) => daysApart(a, ev.date) - daysApart(b, ev.date))[0];
    const row = { slug: race.slug, name: ev.name, aims: ev.endDate ? `${ev.date}..${ev.endDate}` : ev.date, raceUrl: ev.raceUrl, icsUrl: ev.icsUrl };
    if (near) differs.push({ ...row, file: near });
    else unlisted.push({ ...row, file: race.editions.some((e) => e.date === null) ? 'date to be announced' : 'no edition' });
  }

  const raceCount = new Set(events.map((e) => e.raceId)).size;
  const lines = [];
  lines.push(`AIMS calendar vs data/races.json (file verified_on ${verifiedOn}, today ${today})`);
  lines.push(`Source: ${htmlAt !== -1 ? args[htmlAt + 1] : CALENDAR_URL}`);
  lines.push(`India entries on AIMS: ${events.length} (${raceCount} races); matched to the file: ${matched} entries`);
  lines.push('');
  lines.push(`Races on AIMS missing from the file: ${missing.size}`);
  for (const ev of missing.values()) lines.push(`  - ${ev.name} [${ev.codes.join(',') || '?'}] ${ev.when.join(', ')}  ${ev.raceUrl}`);
  lines.push('');
  lines.push(`Date differs between AIMS and the file: ${differs.length}`);
  for (const d of differs) lines.push(`  - ${d.slug}: AIMS ${d.aims}, file ${d.file}  ${d.icsUrl || d.raceUrl}`);
  lines.push('');
  lines.push(`Upcoming AIMS date with no dated edition in the file: ${unlisted.length}`);
  for (const d of unlisted) lines.push(`  - ${d.slug}: AIMS ${d.aims}, file has ${d.file}  ${d.icsUrl || d.raceUrl}`);
  if (failed.length) {
    lines.push('');
    lines.push(`Could not read the .ics for ${failed.length} entries (fell back to the calendar heading):`);
    for (const f of failed) lines.push(`  - ${f.name}: ${f.error}`);
  }
  lines.push('');
  lines.push('No files were changed.');
  console.log(lines.join('\n'));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((e) => {
    console.error(`sync-aims failed: ${e.message}`);
    process.exit(1);
  });
}
