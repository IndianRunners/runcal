import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { byClub } from '../lib/clubs.js';

const [pr, mp] = JSON.parse(readFileSync(new URL('../data/clubs.json', import.meta.url)));
const run = (hosted_by, kind = 'run') => ({ hosted_by, kind });
assert.ok(byClub(run('PuneRunners'), pr) && byClub(run('Pune Runners Club x Deccan Striders'), pr) && byClub(run('PuneRunners', 'shakeout'), pr) && byClub(run('morning  pedal', 'ride'), mp));
assert.ok(!byClub(run(null), pr) && !byClub(run('Deccan Striders'), pr) && !byClub(run('PuneRunners', 'ride'), pr) && !byClub(run('Morning Pedal'), mp));
// What the form fills in must pass the database's own checks: length, and no links in the text.
for (const c of [pr, mp]) {
  const all = [c.notes, ...(c.lines || [])].filter(Boolean).join('. ');
  assert.ok(all.length <= 500 && !/(https?:\/\/|www\.|\.(com|in|net|org|xyz|io|ru)\b)/i.test(all));
}
console.log('pass  clubs: a club’s own runs, and nobody else’s');
