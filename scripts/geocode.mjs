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
const SPELLINGS = { Panaji: ['Panjim'], Lonavala: ['Lonavla'], Tawang: ['Tawang Town'] };
const norm = (v) => String(v || '').toLowerCase().replace(/[^a-z]/g, '');
const same = (a, b) => !!a && !!b && (norm(a) === norm(b) || norm(a).includes(norm(b)) || norm(b).includes(norm(a)));
const cities = [...new Map(races.map((r) => [r.city, r.state])).entries()].sort();

for (const [city, state] of cities) {
  if (have[city]) { out[city] = have[city]; continue; }
  // Only the same name in the race's own state counts: several Indian towns share a name.
  let hits = [], hit = null;
  for (const name of [city, ...(SPELLINGS[city] || [])]) {
    const u = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(name)}&countryCode=IN&count=10`;
    hits = (await fetch(u).then((r) => r.json()).catch(() => ({}))).results || [];
    hit = hits.find((h) => norm(h.name) === norm(name) && same(h.admin1, state));
    if (hit) break;
  }
  if (!hit) { console.log(`no match  ${city}, ${state}  (${hits.map((h) => h.admin1).join(' / ') || 'nothing'})`); continue; }
  out[city] = { lat: +hit.latitude.toFixed(3), lon: +hit.longitude.toFixed(3), alt: Math.round(hit.elevation) };
  console.log(`ok        ${city} (${hit.name}, ${hit.admin1}): ${out[city].lat}, ${out[city].lon}, ${out[city].alt} m`);
}
writeFileSync(file, JSON.stringify(out, null, 2) + '\n');
console.log(Object.keys(out).length, 'of', cities.length, 'cities');
