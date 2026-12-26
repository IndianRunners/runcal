// Looks up coordinates and altitude for every race city (Open-Meteo geocoding,
// GeoNames data) and writes data/cities.json. Run after adding a city:
//   node scripts/geocode.mjs
// A city that cannot be matched is left out, and its race pages show no weather.
import { readFileSync, writeFileSync } from 'node:fs';

const file = new URL('../data/cities.json', import.meta.url);
const { races } = JSON.parse(readFileSync(new URL('../data/races.json', import.meta.url), 'utf8'));
const have = (() => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch { return {}; } })();
const out = {};
// Other spellings the gazetteer uses for the same place.
const SPELLINGS = { Mysuru: ['Mysore'], Mangaluru: ['Mangalore'], Belagavi: ['Belgaum'], Vijayapura: ['Bijapur'], Ooty: ['Udhagamandalam'], Kozhikode: ['Calicut'], Kannur: ['Cannanore'], Palakkad: ['Palghat'], Madgaon: ['Margao'], Virar: ['Vasai-Virar'], Beed: ['Bid'], Balangir: ['Balāngīr'], Panaji: ['Panjim'], Lonavala: ['Lonavla'], Tawang: ['Tawang Town'] };
const norm = (v) => String(v || '').normalize('NFD').toLowerCase().replace(/[^a-z]/g, '');
const same = (a, b) => !!a && !!b && (norm(a) === norm(b) || norm(a).includes(norm(b)) || norm(b).includes(norm(a)));
const cities = [...new Map(races.map((r) => [r.city, r.state])).entries()].sort();

async function look([city, state]) {
  if (have[city]) { out[city] = have[city]; return; }
  // Only the same name in the race's own state counts: several Indian towns share a name.
  let hits = [], hit = null;
  for (const name of [city, ...(SPELLINGS[city] || [])]) {
    const u = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&countryCode=IN&count=10`;
    hits = (await fetch(u, { signal: AbortSignal.timeout(15000) }).then((r) => r.json()).catch(() => ({}))).results || [];
    hit = hits.find((h) => norm(h.name) === norm(name) && same(h.admin1, state));
    if (hit) break;
  }
  if (!hit) { console.log(`no match  ${city}, ${state}  (${hits.map((h) => h.admin1).join(' / ') || 'nothing'})`); return; }
  out[city] = { lat: +hit.latitude.toFixed(3), lon: +hit.longitude.toFixed(3), alt: Math.round(hit.elevation) };
  console.log(`ok        ${city} (${hit.name}, ${hit.admin1}): ${out[city].lat}, ${out[city].lon}, ${out[city].alt} m`);
}
for (let i = 0; i < cities.length; i += 8) await Promise.all(cities.slice(i, i + 8).map(look));
writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(out).sort()), null, 2) + '\n');
console.log(Object.keys(out).length, 'of', cities.length, 'cities');
