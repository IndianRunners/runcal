// Race checklist: every fact names a race we list, a known item, the exact words read and where.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (f) => JSON.parse(readFileSync(new URL(`../data/${f}`, import.meta.url)));
const all = read('races.json');
const slugs = new Set((Array.isArray(all) ? all : all.races).map((r) => r.slug));
for (const [slug, facts] of Object.entries(read('race-checks.json'))) {
  assert.ok(slugs.has(slug), `${slug} is not a race`);
  for (const [key, f] of Object.entries(facts)) {
    const at = `${slug}.${key}`;
    assert.ok(['permission', 'police', 'roads', 'water', 'medical', 'route', 'insurance', 'course', 'tracking'].includes(key), at);
    assert.ok(f.note && f.quote && /^https:\/\//.test(f.url) && Number.isInteger(f.edition), at);
    assert.ok(!/₹|\bRs\b/.test(f.note), `${at}: no prices`);
  }
}
console.log('checks: all passed');
