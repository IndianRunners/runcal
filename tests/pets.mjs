import assert from 'node:assert/strict';
import { PETS, NEEDS, wake, wants, asker, giveUp, turnsDown } from '../lib/pets.js';

const now = Date.UTC(2026, 11, 22), MIN = 6e4, by = (n) => PETS.find((p) => p.name === n);
let s = wake(null, now, () => 0.5);
assert.equal(asker(PETS, s, now), null); // nobody asks the moment you arrive
assert.deepEqual(asker(PETS, s, now + MIN / 2), { name: 'Adrak', need: 'food' });
// Meeting one animal's need leaves the others as they were.
const fed = { ...s, Adrak: { ...s.Adrak, food: now + MIN } };
assert.deepEqual(asker(PETS, fed, now + MIN), { name: 'Laddoo', need: 'pet' });
assert.equal(wants(by('Adrak'), fed.Adrak, now + 6 * MIN), null);
// Away for a week: each wants only what it loves.
s = wake(Object.fromEntries(PETS.map((p) => [p.name, Object.fromEntries(NEEDS.map((n) => [n, now - 7 * 1440 * MIN]))])), now);
for (const p of PETS) { assert.equal(wants(p, s[p.name], now), p.loves); assert.equal(NEEDS.filter((n) => now - s[p.name][n] >= p.every[n] * MIN).length, 1); }
assert.equal(wants(by('Mirch'), s.Mirch, now, ['play']), null); // no play on offer, no asking for it
assert.equal(wants(by('Adrak'), { ...s.Adrak, nap: true }, now), null);
const g = giveUp(by('Adrak'), s.Adrak, 'food', now);
assert.ok(!wants(by('Adrak'), g, now + 2 * MIN) && wants(by('Adrak'), g, now + 3 * MIN) === 'food');
assert.ok(turnsDown(by('Elaichi'), { food: now - MIN }, 'food', now) && !turnsDown(by('Adrak'), { food: now - MIN }, 'food', now));
// A damaged or future-dated memory is not trusted.
assert.ok(NEEDS.every((n) => wake({ Adrak: { [n]: 'x' } }, now).Adrak[n] <= now && wake({ Adrak: { [n]: now + 1e9 } }, now).Adrak[n] <= now));
console.log('pass  pets: each asks for its own things, one at a time');
