import assert from 'node:assert/strict';
import { PETS, NEEDS, SCENES, wake, wants, asker, turnsDown, together, pastime, alone, favourite, sleepy, begs } from '../lib/pets.js';

const now = Date.UTC(2026, 11, 22), MIN = 6e4, by = (n) => PETS.find((p) => p.name === n);
// Quiet on arrival, then one at a time and well apart: first visit, or back after a week.
const week = Object.fromEntries(PETS.map((p) => [p.name, Object.fromEntries(NEEDS.map((n) => [n, now - 7 * 1440 * MIN]))]));
const almost = Object.fromEntries(PETS.map((p) => [p.name, Object.fromEntries(NEEDS.map((n) => [n, now - (p.every[n] - 0.1) * MIN]))]));
for (const saved of [null, week]) {
  const s = wake(saved, now, () => 0.5);
  assert.equal(asker(PETS, s, now + 1.9 * MIN), null);
  assert.deepEqual(asker(PETS, s, now + 2 * MIN), { name: 'Adrak', need: 'food' });
  const asks = PETS.flatMap((p) => NEEDS.map((n) => (s[p.name][n] + p.every[n] * MIN - now) / MIN)).filter((m) => m <= 30);
  assert.deepEqual(asks.sort((a, b) => a - b), [2, 8, 14, 20]);
}
assert.equal(asker(PETS, wake(almost, now), now + 1.9 * MIN), null);
const s = wake(null, now, () => 0.5), fed = { ...s, Adrak: { ...s.Adrak, food: now + 2 * MIN } };
// Meeting one animal's need leaves the others as they were.
assert.deepEqual(asker(PETS, fed, now + 8 * MIN), { name: 'Laddoo', need: 'pet' });
assert.equal(wants(by('Mirch'), week.Mirch, now, NEEDS), null); // nothing on offer, nothing asked
assert.equal(wants(by('Adrak'), { ...week.Adrak, nap: true }, now), null);
assert.ok(turnsDown(by('Elaichi'), { food: now - MIN }, 'food', now) && !turnsDown(by('Adrak'), { food: now - MIN }, 'food', now));
// A damaged or future-dated memory is not trusted.
assert.ok(NEEDS.every((n) => Number.isFinite(wake({ Adrak: { [n]: 'x' } }, now).Adrak[n]) && wake({ Adrak: { [n]: now + 1e9 } }, now).Adrak[n] < now + 3 * MIN));

// Every plan stays inside the gap, wide or narrow, wherever the two begin, and every pose has a length.
const good = (plan) => plan.every((x) => (x.to === undefined ? x.mode && x.secs > 0 : x.to >= -1e-9 && x.to <= 1 + 1e-9));
for (const [id, scene] of Object.entries(SCENES)) for (const touch of [0.06, 0.4, 0.7]) for (const a of [0, 0.3, 0.5, 1]) for (const b of [0, 0.5, 0.52, 1]) {
  const [pa, pb] = scene.plan(a, b, touch);
  assert.ok(good(pa) && good(pb), `${id} ${touch} ${a} ${b}`);
}
for (const p of PETS) for (const r of [0, 0.4, 0.99]) for (const x of [0, 0.5, 1]) assert.ok(good(pastime(p, x, () => r)));
for (const p of PETS) for (const n of NEEDS) assert.ok(good(alone[n](p)));
// Only those who are free take part.
assert.equal(together({ Elaichi: 0.5 }, 0.1), null);
for (let i = 0; i < 50; i++) assert.deepEqual(Object.keys(together({ Laddoo: 0.2, Elaichi: 0.8 }, 0.1).plans).sort(), ['Elaichi', 'Laddoo']);
// It takes three kindnesses to be somebody's person, and the count survives a visit but not damage.
const cared = (c) => wake(Object.fromEntries(PETS.map((p, i) => [p.name, { care: c[i] }])), now);
assert.equal(favourite(PETS, cared([2, 0, 1, 0])), null);
assert.equal(favourite(PETS, cared([3, 0, 7, 'x'])), 'Elaichi');
assert.equal(cared([-1, 0, 0, 'x']).Mirch.care + cared([-1, 0, 0, 0]).Adrak.care, 0);
assert.ok(sleepy(by('Mirch'), 23) > 0.5 && sleepy(by('Mirch'), 12) === by('Mirch').doze && sleepy(by('Elaichi'), 2) < 1);
for (const x of [0, 0.5, 1]) for (const touch of [0.06, 0.7]) assert.ok(good(begs({ Laddoo: 0.3, Adrak: 0.9 }, 'Laddoo', x, touch).plan));
assert.equal(begs({ Laddoo: 0.3 }, 'Adrak', 0, 0.1).name, 'Laddoo');
assert.equal(begs({ Mirch: 0.3 }, 'Adrak', 0, 0.1), null);
console.log('pass  pets: seldom asking, busy with their own day and each other');
