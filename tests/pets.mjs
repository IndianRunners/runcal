import assert from 'node:assert/strict';
import { thoughts, quiet, fresh, MOODS } from '../lib/feel.js';
import { answers } from '../lib/zed.js';
import { today, meet, meeting, MEETINGS, TEMPERS, HABITS } from '../lib/petlife.js';
import { PETS, NEEDS, SCENES, wake, wants, asker, turnsDown, together, pastime, alone, favourite, sleepy, begs, races, dayKind } from '../lib/pets.js';

const now = Date.UTC(2026, 11, 22), MIN = 6e4, by = (n) => PETS.find((p) => p.name === n);
// Quiet on arrival, then one at a time and well apart: first visit, or back after a week.
const week = Object.fromEntries(PETS.map((p) => [p.name, Object.fromEntries(NEEDS.map((n) => [n, now - 7 * 1440 * MIN]))]));
const almost = Object.fromEntries(PETS.map((p) => [p.name, Object.fromEntries(NEEDS.map((n) => [n, now - (p.every[n] - 0.1) * MIN]))]));
for (const saved of [null, week]) {
  const s = wake(saved, now, () => 0.5);
  assert.equal(asker(PETS, s, now + 1.9 * MIN), null);
  assert.deepEqual(asker(PETS, s, now + 2 * MIN), { name: 'Adrak', need: 'food' });
  const asks = PETS.flatMap((p) => NEEDS.map((n) => (s[p.name][n] + p.every[n] * MIN - now) / MIN)).filter((m) => m <= 30);
  assert.deepEqual(asks.sort((a, b) => a - b), [2, 8, 14, 20, 26]);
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
  for (const who of scene.who) {
    const plans = scene.plan(...[a, b, 0.3, 0.9].slice(0, who.length), touch);
    assert.ok(plans.length === who.length && plans.every(good), `${id} ${touch} ${a} ${b}`);
  }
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
for (const x of [0, 0.5, 1]) for (const touch of [0.06, 0.7]) assert.ok(good(races({ Laddoo: 0.3, Mirch: 0.9 }, 'Mirch', x, touch).plan));
assert.equal(races({ Mirch: 0.3, Adrak: 0.5 }, 'Mirch', 0, 0.1), null);
assert.equal(begs({ Mirch: 0.3 }, 'Adrak', 0, 0.1), null);
// Each kind of day comes round, holds till midnight, and has its own games, for all four or for two.
const all4 = { Adrak: 0, Laddoo: 0.3, Elaichi: 0.6, Mirch: 1 }, week8 = Array.from({ length: 56 }, (_, i) => dayKind(new Date(now + i * 864e5).toISOString().slice(0, 10)));
for (const day of [null, 'lazy', 'feisty', 'friends']) assert.ok(week8.filter((d) => d === day).length >= 7, `${day}`);
for (const day of ['lazy', 'feisty', 'friends']) for (let i = 0; i < 30; i++) { let n = 0; assert.equal(SCENES[together(all4, 0.1, { day }, () => (n++ ? Math.random() : 0)).id].day, day); }
assert.ok(together({ Laddoo: 0, Elaichi: 1 }, 0.1, { calm: true, day: 'feisty' }));
// A calm day has no romping.
for (let i = 0; i < 50; i++) assert.ok(['hello', 'cuddle', 'wash', 'supper', 'heap'].includes(together({ Adrak: 0, Laddoo: 0.3, Elaichi: 0.6, Mirch: 1 }, 0.1, { calm: true }).id));

// What they say is only ever what is known.
const noon = Date.UTC(2026, 11, 22, 7), day = (n) => new Date(noon + n * 864e5).toISOString(), date = (n) => day(n).slice(0, 10);
const say = (ctx) => thoughts(ctx, noon).map((t) => t.text), run = (n, km) => ({ started_at: day(-n), distance_m: km * 1000 }), A = (n) => [{ name: 'A Run', date: date(n) }];
assert.deepEqual(say({}), []);
assert.match(say({ races: A(0) })[0], /race day! Enjoy A Run/);
assert.match(say({ races: A(1) })[0], /A Run is tomorrow/);
assert.match(say({ races: A(-1) })[0], /A Run was yesterday/);
assert.match(say({ races: A(7) })[0], /^7 days to A Run. We believe/);
assert.match(say({ races: A(60) })[0], /^60 days to A Run. One run/);
assert.deepEqual(say({ races: A(61) }), []);
assert.deepEqual(say({ races: A(-2) }), []);
const past = [run(4, 8), run(6, 5), run(9, 10)];
assert.match(say({ runs: [run(1, 21.1), ...past] })[0], /^21.1 km yesterday, your most in weeks/);
assert.deepEqual(say({ runs: [run(1, 10), ...past] }), []); // equalled is not the most
assert.deepEqual(say({ runs: [run(1, 21.1)] }), []); // nothing to compare it with
assert.match(say({ runs: [run(0, 5), run(0, 2.04)] })[0], /^7 km today/);
assert.match(say({ runs: [run(0, 5), run(1, 9), run(2, 5)] })[1], /^3 days in a row/);
assert.deepEqual(say({ runs: [run(8, 5)] }), ['The road is still there. No hurry.']);
assert.deepEqual(say({ mood: 'low', races: A(5), runs: [run(8, 5)] }), []); // no pushing on a low day
assert.equal(say({ mood: 'low', races: A(0) }).length, 1);
// Once in four hours, nothing twice in a day, everything again tomorrow.
const list = [{ text: 'a' }, { text: 'b' }], said = { at: noon, day: date(0), texts: ['a'] };
assert.ok(quiet(said, noon + 3.9 * 36e5) && !quiet(said, noon + 4 * 36e5) && !quiet(null, noon) && !quiet({ at: noon + 1 }, noon));
assert.equal(fresh(list, said, noon).text, 'b');
assert.equal(fresh(list.slice(0, 1), said, noon), null);
assert.equal(fresh(list, said, noon + 864e5).text, 'a');
assert.ok(Object.values(MOODS).every((m) => by(m.who)));
// Every meeting that can be made up: inside the gap, from any two places, on any width. A calm one never romps.
const pairs = PETS.length * (PETS.length - 1);
assert.ok(MEETINGS.length * pairs > 20000, `${MEETINGS.length * pairs}`);
for (const m of MEETINGS) for (const touch of [0.06, 0.4, 0.7]) for (const a of [0, 0.5, 1]) for (const b of [0, 0.52, 1]) assert.ok(meeting(a, b, touch, m).every(good), `${JSON.stringify(m)} ${touch} ${a} ${b}`);
for (const m of MEETINGS.filter((q) => q.calm)) assert.ok(!meeting(0.2, 0.8, 0.1, m).flat().some((x) => x.run || x.hop || ['swat', 'roll', 'trot'].includes(x.mode)), JSON.stringify(m));
assert.equal(meet({ Zed: 0.1 }, 0.1), null);
for (let i = 0; i < 50; i++) assert.equal(Object.keys(meet({ Zed: 0.1, Mitthu: 0.4, Adrak: 0.9 }, 0.1).plans).length, 2);
for (const h of Object.values(HABITS)) for (const x of [0, 0.5, 1]) assert.ok(good(h(x)));
// Today's character holds all day and changes with the days; what it needs, and how often, does not.
const seen = new Set();
for (let i = 0; i < 400; i++) for (const p of PETS) { const t = today(p, new Date(now + i * 864e5).toISOString().slice(0, 10)); seen.add(`${p.name} ${t.temper} ${t.habit}`); assert.ok(t.speed > 10 && t.doze <= 0.8 && t.idle[0] >= 2 && t.every === p.every); }
assert.ok(seen.size > 400, `${seen.size}`);
assert.deepEqual(today(by('Zed'), '2026-12-22'), today(by('Zed'), '2026-12-22'));

// Zed counts and does not guess. now is Tuesday 22 December, 12:30 in India.
const zed = (o) => answers({ user: {}, ...o }, noon), four = [run(1, 10), run(2, 21.1), run(7, 5), run(8, 8), run(9, 18), run(40, 99)];
assert.equal(zed({ races: [{ name: 'Old', date: date(-1) }, ...A(12)] })[0], 'A Run is in 12 days, Sun 3 Jan 2027.');
assert.equal(zed({ runs: four })[0], 'This week: 10 km in 1 run. By this time last week: 13 km.');
assert.equal(zed({ runs: four })[1], 'Last 4 weeks: 62.1 km in 5 runs. The longest was 21.1 km, on Sun 20 Dec 2026.');
assert.ok(!zed({ runs: four, mood: 'low' }).some((t) => /km in/.test(t)) && !zed({}).some((t) => /week/.test(t)));
assert.ok(zed({ runs: [2, 9, 16].map((n) => run(n, 9)).concat([1, 3, 4].map((n) => run(n, 5))) }).includes('Pattern found: Sunday is your day. 3 of your last 6 runs.'));
const seat = Object.fromEntries(PETS.map((p) => [p.name, Object.fromEntries(NEEDS.map((n) => [n, noon]))]));
seat.Mirch.play = noon - 40 * MIN;
assert.ok(zed({ pets: PETS.map((p) => today(p, date(0))), state: seat }).includes('Mirch will ask for a game in 10 min.'));
assert.ok(zed({}).includes('9 days left in 2026.') && answers({}, noon).at(-1).startsWith('Sign in'));
assert.ok(zed({}).some((t) => /^\d:\d\d \/km all the way is a (2:4|1:4|2:|3:|4:|5:)/.test(t)), zed({}).join());
console.log(`pass  pets: ${MEETINGS.length * pairs} meetings, ${PETS.length * Object.keys(TEMPERS).length * Object.keys(HABITS).length} characters`);
console.log('pass  pets: seldom asking, busy with their own day and each other');
