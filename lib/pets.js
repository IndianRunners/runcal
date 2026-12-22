// The animals in the header: who they are, and when each one wants something.
// every: minutes until it wants that again. loves: what it asks for first.
// aloof: does not look round when the pointer comes near. speed: px a second. idle: seconds it stays put. doze: how often a rest turns into sleep.
export const NEEDS = ['food', 'water', 'pet', 'play'];
export const PETS = [
  {
    name: 'Adrak', kind: 'cat', about: 'ginger cat, always hungry', coat: ['#e8944a', '#c56f2b', '#fbe6cf'], eye: '#23202a', w: 36,
    every: { food: 40, water: 120, pet: 150, play: 300 }, loves: 'food', speed: 34, idle: [8, 18], doze: 0.25, rest: 'sit', eatsAnyway: true,
    says: { food: 'Hungry. Again.', water: 'A little water?', pet: 'Chin scratch, please.', play: 'Fine, one game.', ok: 'Is it dinner yet?', petted: 'Purring.', nap: 'Dreaming of fish.' },
  },
  {
    name: 'Laddoo', kind: 'dog', about: 'golden retriever, loves everyone', coat: ['#e2a94f', '#b97a2b', '#f9e6bd'], eye: '#2b211c', w: 44,
    every: { food: 120, water: 100, pet: 35, play: 70 }, loves: 'pet', speed: 60, idle: [5, 11], doze: 0.08, rest: 'sit', eatsAnyway: true,
    says: { food: 'Food? Food!', water: 'All that running. Water?', pet: 'Pet me! Please!', play: 'Throw it! Throw it!', ok: 'Best day ever.', petted: 'Tail at full speed.', nap: 'Paws still running.' },
  },
  {
    name: 'Elaichi', kind: 'cat', about: 'grey cat, shy and sleepy', coat: ['#9aa3b2', '#707a8c', '#eef1f6'], eye: '#23202a', w: 36,
    every: { food: 200, water: 150, pet: 240, play: 600 }, loves: 'water', speed: 22, idle: [16, 34], doze: 0.6, rest: 'loaf', patience: 3, aloof: true,
    says: { food: 'A small bite, perhaps.', water: 'Fresh water, please.', pet: 'You may pet me. Briefly.', play: 'If you insist.', ok: 'Quiet is nice.', petted: 'A slow blink.', enough: 'That is enough.', full: 'No, thank you.', nap: 'Do not disturb.' },
  },
  {
    name: 'Mirch', kind: 'cat', about: 'black and white cat, full of mischief', coat: ['#4a4754', '#35323e', '#f4f1ea'], eye: '#ffd76a', w: 36,
    every: { food: 150, water: 170, pet: 220, play: 50 }, loves: 'play', speed: 70, idle: [4, 10], doze: 0.05, rest: 'sit', zooms: 0.35,
    says: { food: 'Snack, then chaos.', water: 'Water. Quickly.', pet: 'Catch me first.', play: 'Yarn. Now.', ok: 'Plotting something.', petted: 'Pretends not to like it.', full: 'Too busy to eat.', nap: 'Recharging.' },
  },
];
const MIN = 6e4;

// saved: { [name]: { food, water, pet, play: when it last had it, nap, care: times looked after } }, or nothing on a first visit.
// Nobody asks for the first two minutes. After that they come six minutes apart, each for what it loves.
export function wake(saved, now, rand = Math.random) {
  return Object.fromEntries(PETS.map((p, i) => {
    const was = saved?.[p.name] || {}, s = { nap: was.nap === true, care: was.care > 0 ? Math.floor(was.care) : 0 };
    for (const n of NEEDS) {
      const every = p.every[n] * MIN, t = was[n];
      const due = now + (2 + i * 6) * MIN;
      s[n] = Number.isFinite(t) && t <= now && now - t < every ? (t + every < due ? due - every : t)
        : n === p.loves ? due - every : now - every * (0.1 + rand() * 0.4);
    }
    return [p.name, s];
  }));
}

// What this one wants most, or null. skip: needs that cannot be met here.
export function wants(p, s, now, skip = []) {
  if (s.nap) return null;
  const due = NEEDS.filter((n) => !skip.includes(n)).map((n) => [n, (now - s[n]) / (p.every[n] * MIN)]).filter(([, k]) => k >= 1);
  return due.sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

// One asks at a time: whoever has waited longest past its turn.
export function asker(pets, state, now, skip) {
  return pets.map((p) => ({ name: p.name, need: wants(p, state[p.name], now, skip) })).filter((a) => a.need)
    .sort((a, b) => over(b, state, now) - over(a, state, now))[0] || null;
}
const over = ({ name, need }, state, now) => now - state[name][need] - PETS.find((p) => p.name === name).every[need] * MIN;

// A fussy one turns down a meal when it has just had one.
export const turnsDown = (p, s, need, now) => !p.eatsAnyway && (need === 'food' || need === 'water') && now - s[need] < p.every[need] * MIN * 0.3;

// Whoever has been looked after most knows it, from the third time on.
export function favourite(pets, state) {
  const [best] = [...pets].sort((a, b) => state[b.name].care - state[a.name].care);
  return best && state[best.name].care >= 3 ? best.name : null;
}
// Late in the evening and before dawn, a rest turns into sleep far more often.
export const sleepy = (p, hour) => (hour >= 22 || hour < 5 ? 0.5 + p.doze / 2 : p.doze);

// ---- What they do without you ------------------------------------------------
// A plan is a list of steps: a walk { to, secs, run } or a pose { mode, secs, back, item, hop, heart }.
// Places run from 0 to 1 along the gap. touch: how far apart two sit side by side.
const clamp = (x) => Math.min(1, Math.max(0, x));

// Nobody came, so it sees to itself.
export const alone = {
  food: () => [{ mode: 'eat', secs: 5, item: 'food' }],
  water: () => [{ mode: 'eat', secs: 4, item: 'water' }],
  pet: (p) => [{ mode: p.kind === 'dog' ? 'bow' : 'groom', secs: 3 }],
  play: () => [{ mode: 'sit', secs: 0.4, hop: true }, { mode: 'bow', secs: 1.2 }, { mode: 'sit', secs: 0.4, hop: true }],
};
const turn = (n, secs) => Array.from({ length: n }, (_, i) => ({ mode: 'trot', secs, back: i % 2 === 0 }));
const PASTIMES = {
  Adrak: [() => [{ mode: 'groom', secs: 5 }], (x) => [{ to: x < 0.5 ? x + 0.2 : x - 0.2 }, { mode: 'eat', secs: 4, item: 'food' }, { mode: 'groom', secs: 3 }], () => [{ mode: 'bow', secs: 2 }]],
  Laddoo: [() => [...turn(8, 0.28), { mode: 'sit', secs: 2 }], () => [{ mode: 'bow', secs: 1.5 }, { mode: 'sit', secs: 1 }], () => [{ mode: 'eat', secs: 3, item: 'water' }]],
  Elaichi: [() => [{ mode: 'groom', secs: 8 }], () => [{ mode: 'bow', secs: 2.5 }, { mode: 'nap', secs: 25 }], () => [{ mode: 'nap', secs: 35 }]],
  Mirch: [(x) => [{ mode: 'bow', secs: 1.4 }, { to: x < 0.5 ? x + 0.12 : x - 0.12, secs: 0.35 }, { mode: 'sit', secs: 0.5, hop: true }], () => [...turn(6, 0.18)], () => [{ mode: 'groom', secs: 3 }]],
};
export const pastime = (p, x, rand = Math.random) => PASTIMES[p.name][Math.floor(rand() * 3)](x);

// Two of them together. who: the pairs that would. plan(a, b, touch): their places in, their plans out;
// ball: [from, to, seconds] when one rolls between them.
export const SCENES = {
  // Tag, there and back, with the roles swapped.
  chase: {
    who: [['Mirch', 'Laddoo'], ['Mirch', 'Adrak'], ['Laddoo', 'Mirch']],
    plan: (a, b, touch) => {
      const far = a < 0.5 ? 1 : 0, near = 1 - far, to = far ? -touch : touch;
      return [
        [{ mode: 'bow', secs: 0.8, back: b < a }, { to: far, secs: 1.8, run: 3 }, { mode: 'sit', secs: 0.9, hop: true, back: far === 1 }, { to: clamp(near - to), secs: 2, run: 3 }, { mode: 'sit', secs: 2 }],
        [{ mode: 'sit', secs: 1.1, back: a < b }, { to: far + to, secs: 1.9, run: 3 }, { mode: 'sit', secs: 0.3, hop: true }, { to: near, secs: 1.8, run: 3 }, { mode: 'sit', secs: 2, back: far === 0 }],
      ];
    },
  },
  // One wanders over to say hello.
  hello: {
    who: [['Laddoo', 'Adrak'], ['Laddoo', 'Mirch'], ['Laddoo', 'Elaichi'], ['Adrak', 'Mirch']],
    plan: (a, b, touch) => { const { to, left, secs } = beside(a, b, touch); return [[{ to, secs }, { mode: 'sit', secs: 4, back: !left, heart: true }], [{ mode: 'sit', secs: secs + 4, back: left, heart: true }]]; },
  },
  // Asleep side by side.
  cuddle: {
    who: [['Adrak', 'Elaichi'], ['Laddoo', 'Elaichi'], ['Laddoo', 'Adrak']],
    plan: (a, b, touch) => { const { to, left, secs } = beside(a, b, touch * 0.85); return [[{ to, secs }, { mode: 'nap', secs: 22, back: !left }], [{ mode: 'groom', secs }, { mode: 'nap', secs: 24, back: left }]]; },
  },
  // Mirch creeps up on somebody quiet, who then leaves.
  ambush: {
    who: [['Mirch', 'Elaichi'], ['Mirch', 'Adrak']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, touch * 1.3), back = !left;
      return [[{ to, secs: secs * 1.6 }, { mode: 'bow', secs: 1.4, back }, { mode: 'sit', secs: 0.5, hop: true, back }, { mode: 'sit', secs: 3, back }],
        [{ mode: 'loaf', secs: secs * 1.6 + 1.5 }, { mode: 'sit', secs: 0.6, hop: true, back: left }, { to: b < 0.5 ? clamp(b + 0.45) : clamp(b - 0.45), secs: 3 }, { mode: 'groom', secs: 4 }]];
    },
  },
  // The ball goes back and forth.
  rally: {
    who: [['Laddoo', 'Mirch'], ['Mirch', 'Adrak']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, Math.max(touch * 2, 0.22)), bat = (back) => [0, 1, 2].flatMap(() => [{ mode: 'bow', secs: 0.9, back }, { mode: 'sit', secs: 0.9, hop: true, back }]);
      return [[{ to, secs }, ...bat(!left)], [{ mode: 'sit', secs, back: left }, ...bat(left).reverse()], [to, b, secs]];
    },
  },
};
// Where a stops to sit next to b, on its own side if there is room, and how long the stroll takes.
function beside(a, b, touch) {
  let left = a <= b;
  if (left && b - touch < 0) left = false; else if (!left && b + touch > 1) left = true;
  const to = clamp(left ? b - touch : b + touch);
  return { to, left, secs: Math.max(0.8, Math.abs(to - a) * 7) };
}
// Somebody is eating at x, the bowl towards the middle: who comes to watch, and how.
export function begs(at, eater, x, touch) {
  const name = ['Laddoo', 'Adrak'].find((n) => n !== eater && at[n] !== undefined);
  if (!name) return null;
  const to = clamp(x + (x > 0.5 ? -1.6 : 1.6) * touch), back = to > x;
  return { name, plan: [{ to, secs: 0.6 + Math.abs(to - at[name]) * 3 }, { mode: 'sit', secs: 2.5, back }, { mode: 'bow', secs: 1.2, back }, { mode: 'sit', secs: 1.5, back }] };
}
// at: { [name]: place } of those free to join in. Null when no pair is. calm: no romping.
export function together(at, touch, calm = false, rand = Math.random) {
  const can = Object.entries(SCENES).filter(([id]) => !calm || id === 'hello' || id === 'cuddle').flatMap(([id, s]) => s.who.filter((w) => w.every((n) => at[n] !== undefined)).map((w) => [id, w]));
  if (!can.length) return null;
  const kinds = [...new Set(can.map((c) => c[0]))], id = kinds[Math.floor(rand() * kinds.length)], pairs = can.filter((c) => c[0] === id), [a, b] = pairs[Math.floor(rand() * pairs.length)][1];
  const [pa, pb, ball] = SCENES[id].plan(at[a], at[b], touch);
  return { id, plans: { [a]: pa, [b]: pb }, ball };
}
