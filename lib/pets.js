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
  {
    name: 'Zed', kind: 'bot', guest: 'zed', about: 'cyborg cat, knows things', coat: ['#98a6c6', '#2c3553', '#cfd8ec'], eye: '#19e3ff', nose: '#ff3ea5', tongue: '#19cdf0', w: 40,
    every: { food: 180, water: 420, pet: 260, play: 200 }, loves: 'food', speed: 70, idle: [6, 14], doze: 0.04, rest: 'sit', label: { food: 'Charge', water: 'Oil' },
    says: { food: 'Battery at nine percent.', water: 'One drop of oil, please.', pet: 'Requesting one pat.', play: 'Proposing: ball.', ok: 'All systems good. Ask me something.', petted: 'Logging this as: nice.', nap: 'Standby.' },
  },
  {
    name: 'Mitthu', kind: 'bird', guest: 'mitthu', about: 'green parakeet, sings and gossips', coat: ['#46b066', '#2b8049', '#c6e58f'], eye: '#23202a', nose: '#e5483d', tongue: '#ee6f86', w: 26,
    every: { food: 90, water: 130, pet: 300, play: 160 }, loves: 'food', speed: 90, idle: [5, 12], doze: 0.1, rest: 'sit', label: { food: 'Chilli' }, eatsAnyway: true,
    says: { food: 'Mirchi! Mirchi!', water: 'A sip, a sip.', pet: 'Scratch the neck. The neck.', play: 'Catch me. You can’t.', ok: 'Heard everything. Telling everyone.', petted: 'Fluffs up.', nap: 'Head under wing.' },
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
// Late in the evening, before dawn and on a lazy day, a rest turns into sleep far more often.
export const sleepy = (p, hour, day) => (day === 'lazy' || hour >= 22 || hour < 5 ? 0.5 + p.doze / 2 : p.doze);

// ---- What they do without you ------------------------------------------------
// A plan is a list of steps: a walk { to, secs, run, carry, back: to walk backwards } or a pose { mode, secs, back, item, hop, heart }.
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
  // Zed scans the place. Mitthu goes up for a look round, or sings.
  Zed: [() => [{ mode: 'groom', secs: 4 }], (x) => [{ to: 0, secs: 2.5 }, { mode: 'groom', secs: 1 }, { to: 1, secs: 5 }, { mode: 'groom', secs: 1 }, { to: x, secs: 2.5 }], () => [{ mode: 'trot', secs: 1.5 }, { mode: 'roll', secs: 0.8 }, { mode: 'sit', secs: 2 }]],
  Mitthu: [(x) => [{ to: 1, secs: 1.6 }, { to: 0, secs: 2.4 }, { to: x, secs: 1.6 }], () => [{ mode: 'sit', secs: 3, note: true }, { mode: 'bow', secs: 1 }], () => [{ mode: 'groom', secs: 3 }, { mode: 'sit', secs: 0.4, hop: true }]],
  Mirch: [(x) => [{ mode: 'bow', secs: 1.4 }, { to: x < 0.5 ? x + 0.12 : x - 0.12, secs: 0.35 }, { mode: 'sit', secs: 0.5, hop: true }], () => [...turn(6, 0.18)], () => [{ mode: 'groom', secs: 3 }]],
};
export const pastime = (p, x, rand = Math.random) => PASTIMES[p.name][Math.floor(rand() * 3)](x);

// Some days are lazy, some feisty, some for friends, the rest ordinary: the same all day, for everyone.
export const DAYS = [null, 'lazy', 'feisty', 'friends'];
export const dayKind = (day) => DAYS[(Date.parse(day) / 864e5 * 7 + Math.floor(Date.parse(day) / (864e5 * 4))) % 4];

// Two or more of them together. who: the groups that would. plan(...places, touch): a plan for each, in that order.
// ball(...): [from, to, seconds] when one rolls between them. day: the kind of day it belongs to. calm: fit for a quiet one.
export const SCENES = {
  // Tag, there and back, with the roles swapped.
  chase: {
    day: 'feisty',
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
    day: 'friends',
    calm: true,
    who: [['Laddoo', 'Adrak'], ['Laddoo', 'Mirch'], ['Laddoo', 'Elaichi'], ['Adrak', 'Mirch'], ['Mitthu', 'Zed'], ['Laddoo', 'Zed']],
    plan: (a, b, touch) => { const { to, left, secs } = beside(a, b, touch); return [[{ to, secs }, { mode: 'sit', secs: 4, back: !left, heart: true }], [{ mode: 'sit', secs: secs + 4, back: left, heart: true }]]; },
  },
  // Asleep side by side.
  cuddle: {
    day: 'lazy',
    calm: true,
    who: [['Adrak', 'Elaichi'], ['Laddoo', 'Elaichi'], ['Laddoo', 'Adrak'], ['Zed', 'Elaichi'], ['Mitthu', 'Laddoo']],
    plan: (a, b, touch) => { const { to, left, secs } = beside(a, b, touch * 0.85); return [[{ to, secs }, { mode: 'nap', secs: 22, back: !left }], [{ mode: 'groom', secs }, { mode: 'nap', secs: 24, back: left }]]; },
  },
  // Mirch creeps up on somebody quiet, who then leaves.
  ambush: {
    day: 'feisty',
    who: [['Mirch', 'Elaichi'], ['Mirch', 'Adrak']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, touch * 1.3), back = !left;
      return [[{ to, secs: secs * 1.6 }, { mode: 'bow', secs: 1.4, back }, { mode: 'sit', secs: 0.5, hop: true, back }, { mode: 'sit', secs: 3, back }],
        [{ mode: 'loaf', secs: secs * 1.6 + 1.5 }, { mode: 'sit', secs: 0.6, hop: true, back: left }, { to: b < 0.5 ? clamp(b + 0.45) : clamp(b - 0.45), secs: 3 }, { mode: 'groom', secs: 4 }]];
    },
  },
  // The ball goes back and forth.
  rally: {
    day: 'friends',
    who: [['Laddoo', 'Mirch'], ['Mirch', 'Adrak']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, Math.max(touch * 2, 0.22)), bat = (back) => [0, 1, 2].flatMap(() => [{ mode: 'bow', secs: 0.9, back }, { mode: 'sit', secs: 0.9, hop: true, back }]);
      return [[{ to, secs }, ...bat(!left)], [{ mode: 'sit', secs, back: left }, ...bat(left).reverse()]];
    },
    ball: (a, b, touch) => { const { to, secs } = beside(a, b, Math.max(touch * 2, 0.22)); return [to, b, secs]; },
  },
  // A play fight: paws, then rolling about, each on its back in turn. Friends again after.
  wrestle: {
    day: 'feisty',
    who: [['Mirch', 'Adrak'], ['Mirch', 'Laddoo'], ['Laddoo', 'Adrak']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, touch * 0.7), bout = (back, first) => [0, 1, 2, 3].map((i) => ({ mode: (i % 2 === 0) === first ? 'swat' : 'roll', secs: 1.1, back }));
      return [[{ to, secs }, { mode: 'bow', secs: 0.8, back: !left }, ...bout(!left, true), { mode: 'sit', secs: 3, back: !left, heart: true }],
        [{ mode: 'sit', secs, back: left }, { mode: 'bow', secs: 0.8, back: left }, ...bout(left, false), { mode: 'groom', secs: 3, back: left }]];
    },
  },
  // Too close for Elaichi: a paw on the nose, a step back, a sorry bow. Then she lets them stay.
  swat: {
    day: 'feisty',
    who: [['Laddoo', 'Elaichi'], ['Adrak', 'Elaichi']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, touch), back = !left, off = clamp(to + (left ? -touch : touch));
      return [[{ to, secs }, { mode: 'trot', secs: 1.2, back }, { mode: 'sit', secs: 0.4, hop: true, back }, { to: off, secs: 0.8, back }, { mode: 'bow', secs: 2, back }, { to, secs: 1.6 }, { mode: 'sit', secs: 4, back, heart: true }],
        [{ mode: 'loaf', secs: secs + 0.6 }, { mode: 'swat', secs: 1.4, back: left }, { mode: 'sit', secs: 4.4, back: left }, { mode: 'loaf', secs: 4, back: left, heart: true }]];
    },
  },
  // One washes the other, then they swap.
  wash: {
    day: 'lazy',
    calm: true,
    who: [['Adrak', 'Elaichi'], ['Adrak', 'Mirch'], ['Elaichi', 'Mirch']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, touch * 0.7), lick = (back) => ({ mode: 'groom', secs: 4, back }), sit = (back) => ({ mode: 'loaf', secs: 4, back, heart: true });
      return [[{ to, secs }, lick(!left), sit(!left)], [{ mode: 'loaf', secs, back: left }, sit(left), lick(left)]];
    },
  },
  // Adrak is eating, and for once shares the bowl.
  supper: {
    day: 'friends',
    calm: true,
    who: [['Laddoo', 'Adrak'], ['Mirch', 'Adrak'], ['Elaichi', 'Adrak']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, touch * 1.35);
      return [[{ to, secs }, { mode: 'eat', secs: 4, back: !left }, { mode: 'sit', secs: 3, back: !left, heart: true }], [{ mode: 'eat', secs: secs + 4.5, item: 'food', back: left }, { mode: 'groom', secs: 3 }]];
    },
  },
  // Tug of war over the ball, nose to nose. Whoever wins runs off with it.
  tug: {
    day: 'feisty',
    who: [['Laddoo', 'Mirch'], ['Laddoo', 'Adrak']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, touch * 1.15), d = touch * 0.3, pull = (x, back, carry) => [d, -d, d, -d, 0].map((by) => ({ to: clamp(x + by), secs: 0.7, back, carry }));
      return [[{ to, secs, carry: true }, ...pull(to, !left, true), { to: left ? 0 : 1, run: 2, carry: true }, { mode: 'sit', secs: 3, back: !left, carry: true }],
        [{ mode: 'bow', secs, back: left }, ...pull(b, left), { mode: 'sit', secs: 0.5, hop: true, back: left }, { to: left ? clamp(touch) : clamp(1 - touch), run: 1.6 }, { mode: 'sit', secs: 2, back: left }]];
    },
  },
  // A lift: Mitthu lands on Laddoo's back and is carried across.
  ride: {
    day: 'friends', calm: true,
    who: [['Mitthu', 'Laddoo']],
    plan: (b, l) => { const far = l < 0.5 ? 1 : 0; return [[{ to: l, secs: 1.4, up: 14 }, { to: far, secs: 7, up: 14, as: 'sit', note: true }, { to: clamp(far ? 0.6 : 0.4), secs: 1.2 }, { mode: 'sit', secs: 2, heart: true }], [{ mode: 'sit', secs: 1.4 }, { to: far, secs: 7 }, { mode: 'sit', secs: 3, heart: true }]]; },
  },
  // The best perch in the house is Zed's head. Zed keeps still.
  perch: {
    day: 'friends', calm: true,
    who: [['Mitthu', 'Zed']],
    plan: (b, z, touch) => [[{ to: z, secs: 1.4, up: 21 }, { mode: 'sit', secs: 5, up: 21, note: true }, { to: clamp(z < 0.5 ? z + touch : z - touch), secs: 1 }, { mode: 'groom', secs: 2 }], [{ mode: 'sit', secs: 6.4 }, { mode: 'sit', secs: 2, heart: true }]],
  },
  // Mirch stalks the bird, pounces, and gets air.
  flyaway: {
    day: 'feisty',
    who: [['Mirch', 'Mitthu'], ['Adrak', 'Mitthu']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, touch), off = clamp(b < 0.5 ? b + 0.5 : b - 0.5);
      return [[{ to, secs: secs * 1.5 }, { mode: 'bow', secs: 1.4, back: !left }, { to: b, secs: 0.3, run: 3 }, { mode: 'sit', secs: 3, back: off < b }], [{ mode: 'groom', secs: secs * 1.5 + 1.2 }, { to: off, secs: 1.6, up: 26 }, { mode: 'sit', secs: 3, back: off > b, note: true }]];
    },
  },
  // Zed shines a red dot along the line, and the cats cannot help it.
  dot: {
    day: 'feisty',
    who: [['Zed', 'Mirch', 'Adrak'], ['Zed', 'Mirch']],
    plan: (z, ...cats) => { cats.pop(); return [[{ mode: 'groom', secs: 7 }, { mode: 'sit', secs: 2, heart: true }], ...cats.map((_, i) => [{ mode: 'bow', secs: 0.8 }, ...[0, 1, 2, 3, 4].map((n) => ({ to: (n % 2 ? 0.2 : 0.8) + (i ? -0.06 : 0.06), secs: 0.9 + i * 0.12, run: 3 })), { mode: 'swat', secs: 1.5 }, { mode: 'sit', secs: 3 }])]; },
    ball: () => [0.2, 0.8, 0.6], red: true,
  },
  // Zed studies one of them, and finds it good.
  scan: {
    calm: true,
    who: [['Zed', 'Adrak'], ['Zed', 'Laddoo'], ['Zed', 'Elaichi'], ['Zed', 'Mitthu']],
    plan: (a, b, touch) => { const { to, left, secs } = beside(a, b, touch); return [[{ to, secs }, { mode: 'groom', secs: 3, back: !left }, { mode: 'sit', secs: 3, back: !left, heart: true }], [{ mode: 'sit', secs: secs + 3, back: left }, { mode: 'sit', secs: 3, back: left, heart: true }]]; },
  },
  // Out for a walk with the ball, and robbed of it.
  steal: {
    day: 'feisty',
    who: [['Mirch', 'Laddoo'], ['Mirch', 'Adrak']],
    plan: (a, b, touch) => {
      const { to, left, secs } = beside(a, b, touch), far = b < 0.5 ? 1 : 0, by = far ? -touch : touch;
      return [[{ to, secs }, { mode: 'swat', secs: 0.6, back: !left }, { to: far, secs: 1.8, run: 3, carry: true }, { mode: 'sit', secs: 4, hop: true, carry: true, back: far === 1 }],
        [{ mode: 'sit', secs: secs + 0.6, back: left, carry: true }, { mode: 'sit', secs: 0.5, hop: true, back: far === 0 }, { to: clamp(far + by), secs: 2, run: 3 }, { mode: 'bow', secs: 2, back: far === 0 }]];
    },
  },
  // Three cats against one dog. They line up, stalk and pounce; Laddoo goes down, breaks free, and they all run after.
  gang: {
    day: 'feisty',
    who: [['Laddoo', 'Mirch', 'Adrak', 'Elaichi']],
    plan: (l, m, a, e, touch) => {
      const side = l < 0.5 ? 1 : -1, back = side > 0, far = back ? 1 : 0;
      return [[{ mode: 'sit', secs: 2.6, back: !back }, { mode: 'bow', secs: 1.6, back: !back }, { mode: 'sit', secs: 0.4, hop: true }, { mode: 'roll', secs: 3, back: !back }, { to: far, secs: 2, run: 3 }, { mode: 'sit', secs: 4, back: far === 1, heart: true }],
        ...[1, 1.7, 2.4].map((n, i) => [{ to: clamp(l + side * touch * (n + 0.7)), secs: 2.6 }, { mode: 'bow', secs: 1.6 + i * 0.15, back }, { to: clamp(l + side * touch * (n - 0.6)), secs: 0.4, run: 3 }, { mode: 'swat', secs: 2.6, back }, { to: clamp(far - side * touch * n), secs: 2.4 + i * 0.3, run: 2 }, { mode: 'sit', secs: 3, back: far === 0 }])];
    },
  },
  // Laddoo goes for a walk, and everyone falls in behind.
  parade: {
    day: 'friends',
    who: [['Laddoo', 'Mirch', 'Adrak', 'Elaichi'], ['Laddoo', 'Adrak', 'Elaichi']],
    plan: (l, ...rest) => {
      const touch = rest.pop(), far = l < 0.5 ? 1 : 0, by = far ? -touch : touch;
      return [[{ mode: 'sit', secs: 0.6, hop: true }, { to: 1 - far, secs: 2 }, { to: far, secs: 9 }, { mode: 'sit', secs: 4, back: far === 1, heart: true }],
        ...rest.map((_, i) => [{ to: clamp(1 - far - by * (i + 1)), secs: 2.4 }, { mode: 'sit', secs: 0.9 + i * 0.5, back: far === 0 }, { to: clamp(far + by * (i + 1)), secs: 9 }, { mode: 'sit', secs: 3, back: far === 0 }])];
    },
  },
  // Everyone asleep in one heap, Laddoo in the middle of it.
  heap: {
    day: 'lazy', calm: true,
    who: [['Laddoo', 'Adrak', 'Elaichi', 'Mirch'], ['Laddoo', 'Adrak', 'Elaichi']],
    plan: (l, ...rest) => {
      const touch = rest.pop(), mid = Math.min(Math.max(l, Math.min(0.5, touch * 1.4)), Math.max(0.5, 1 - touch * 0.7));
      return [l, ...rest].map((x, i) => { const to = clamp(mid + [0, -0.7, 0.7, -1.4][i] * touch), secs = 1 + Math.abs(to - x) * 5; return [{ to, secs }, { mode: 'nap', secs: 30 - secs, back: i === 2 }]; });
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
// A ball is thrown to x: who races the player for it, and ends up a length short.
export function races(at, player, x, touch) {
  const name = ['Mirch', 'Laddoo'].find((n) => n !== player && at[n] !== undefined);
  if (!name) return null;
  const back = x < 0.5;
  return { name, plan: [{ to: clamp(x + (back ? 1 : -1) * touch * 1.2), run: 2 }, { mode: 'sit', secs: 0.5, hop: true, back }, { mode: 'bow', secs: 1.5, back }] };
}
// at: { [name]: place } of those free to join in. Null when no pair is. calm: no romping.
// day: on a lazy, feisty or friendly day, mostly what suits it.
export function together(at, touch, { calm = false, day = null } = {}, rand = Math.random) {
  let can = Object.entries(SCENES).filter(([, s]) => !calm || s.calm).flatMap(([id, s]) => s.who.filter((w) => w.every((n) => at[n] !== undefined)).map((w) => [id, w]));
  if (!can.length) return null;
  const fits = day ? can.filter(([id]) => SCENES[id].day === day) : [];
  if (fits.length && rand() < 0.7) can = fits;
  const kinds = [...new Set(can.map((c) => c[0]))], id = kinds[Math.floor(rand() * kinds.length)], groups = can.filter((c) => c[0] === id), who = groups[Math.floor(rand() * groups.length)][1];
  const places = who.map((n) => at[n]), plans = SCENES[id].plan(...places, touch);
  return { id, plans: Object.fromEntries(who.map((n, i) => [n, plans[i]])), ball: SCENES[id].ball?.(...places, touch), red: SCENES[id].red };
}
