// Build step: read the calendar from Supabase once and write it to JSON.
// Every page is rendered from that file, so browsing never touches the database.
//
// NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY  -> read the `calendar` view
// neither set (local work without a database)             -> read data/races.json
// RUNCAL_REQUIRE_DB=1 makes a missing database a build failure.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import nextEnv from '@next/env';

// Same env files Next reads (.env.production on Vercel, .env.local locally).
nextEnv.loadEnvConfig(new URL('..', import.meta.url).pathname, process.env.NODE_ENV !== 'production' && !process.env.VERCEL);

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const out = new URL('../data/generated/calendar.json', import.meta.url);
mkdirSync(new URL('../data/generated/', import.meta.url), { recursive: true });

function group(rows) {
  const races = new Map();
  for (const r of rows) {
    if (!races.has(r.slug)) {
      races.set(r.slug, {
        id: r.race_id, slug: r.slug, name: r.name, city: r.city, state: r.state,
        organiser: r.organiser, official_url: r.official_url,
        results_archive_url: r.results_archive_url, verified: !!r.verified,
        followers: r.followers || 0, certified: r.certifications || [], editions: [],
      });
    }
    races.get(r.slug).editions.push({
      id: r.edition_id, date: r.date, date_status: r.date_status || (r.date ? 'confirmed' : 'tba'), distances: r.distances || [], entry_price: r.entry_price || {},
      cutoffs: r.cutoffs || {}, start_times: r.start_times || {}, venue: r.venue,
      registration_opens: r.registration_opens, registration_closes: r.registration_closes,
      registration_note: r.registration_note, results_url: r.results_url || null, status: r.status,
      source_url: r.source_url, source_label: r.source_label, verified_on: r.verified_on,
    });
  }
  // Undated editions last: a 'tba' edition is the next one, after any dated history.
  const byDate = (a, b) => (a.date === b.date ? 0 : a.date === null ? 1 : b.date === null ? -1 : a.date.localeCompare(b.date));
  for (const r of races.values()) r.editions.sort(byDate);
  return [...races.values()];
}

function fromSeed(why) {
  if (process.env.RUNCAL_REQUIRE_DB === '1') throw new Error(`RUNCAL_REQUIRE_DB is set: ${why}`);
  const seed = JSON.parse(readFileSync(new URL('../data/races.json', import.meta.url)));
  console.warn(`build-data: ${why}; building from data/races.json`);
  return seed.races.map((r) => ({
    id: null, verified: false, followers: 0, certified: [], discipline: 'run', legs: null, timing_partner: null, ...r,
    editions: r.editions.map((e) => ({ id: null, results_url: null, verified_on: seed.verified_on, date_status: e.date ? 'confirmed' : 'tba', ...e })),
  }));
}

// The database is the source when it is reachable and migrated. Otherwise the
// site still builds from the checked-in seed, so a deploy never takes it down.
let races, source = 'seed';
if (url && key) {
  try {
    const res = await fetch(`${url}/rest/v1/calendar?select=*&order=date.asc.nullslast,name`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!res.ok) throw new Error(`calendar read failed: ${res.status} ${(await res.text()).slice(0, 200)}`);
    races = group(await res.json());
    // "N going" on the calendar: one row per edition. A failed read fails the
    // build like the calendar does, rather than shipping every race at 0.
    const cc = await fetch(`${url}/rest/v1/edition_going?select=edition_id,going`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!cc.ok) throw new Error(`going counts read failed: ${cc.status}`);
    const total = new Map((await cc.json()).map((c) => [c.edition_id, c.going]));
    for (const r of races) for (const e of r.editions) e.going = total.get(e.id) || 0;
    // Triathlons and duathlons with their legs, and who timed each race.
    const md = await fetch(`${url}/rest/v1/races?select=slug,discipline,legs,timing_partner`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!md.ok) throw new Error(`race details read failed: ${md.status}`);
    const more = new Map((await md.json()).map((m) => [m.slug, m]));
    for (const r of races) { const m = more.get(r.slug); r.discipline = m?.discipline || 'run'; r.legs = m?.legs || null; r.timing_partner = m?.timing_partner || null; }
    // Where each fact was read is kept in the checked-in file only.
    const seed = JSON.parse(readFileSync(new URL('../data/races.json', import.meta.url))).races;
    const from = new Map(seed.map((r) => [r.slug, r.sources]));
    for (const r of races) if (from.get(r.slug)) r.sources = from.get(r.slug);
    source = 'supabase';
  } catch (e) {
    races = fromSeed(`Supabase ${e.message}`);
  }
} else {
  races = fromSeed('Supabase env not set');
}

writeFileSync(out, JSON.stringify({ built_at: new Date().toISOString(), source, races }, null, 1));
console.log(`build-data: ${races.length} races from ${source}`);
