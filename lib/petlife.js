// Who each pet is today, and the meetings nobody scripted: both put together from small parts, so there are thousands.

// Today's temperament changes how it moves and rests, today's habit what it does alone. Its own character stays underneath.
export const TEMPERS = {
  bold: { speed: 1.25 }, shy: { speed: 0.8, idle: 1.4 }, sleepy: { speed: 0.75, doze: 0.3, idle: 1.3 }, silly: { zooms: 0.12, idle: 0.8 },
  grumpy: { patience: 2, idle: 1.2 }, cuddly: { patience: 99 }, curious: { idle: 0.6 }, proud: { speed: 0.9 }, restless: { idle: 0.5, speed: 1.15 }, dreamy: { doze: 0.15, speed: 0.85 },
};
const hop = (secs = 0.45) => ({ mode: 'sit', secs, hop: true });
export const HABITS = {
  'hopping about': () => [hop(), hop(0.6), hop(), { mode: 'sit', secs: 1 }],
  'chasing its own tail': () => [0, 1, 2, 3, 4, 5].map((i) => ({ mode: 'trot', secs: 0.25, back: i % 2 === 0 })),
  'pacing up and down': (x) => [{ to: x < 0.5 ? x + 0.25 : x - 0.25 }, { to: x }, { mode: 'sit', secs: 2 }],
  'rolling over': () => [{ mode: 'bow', secs: 0.8 }, { mode: 'roll', secs: 1.6 }, { mode: 'sit', secs: 2 }],
  'walking backwards': (x) => [{ to: x < 0.5 ? x + 0.15 : x - 0.15, back: x < 0.5 }, { mode: 'sit', secs: 1.5 }],
  'tidying itself': () => [{ mode: 'groom', secs: 4 }, { mode: 'sit', secs: 1 }, { mode: 'groom', secs: 2 }],
  'boxing shadows': () => [{ mode: 'swat', secs: 1.5 }, hop(), { mode: 'swat', secs: 1 }],
  'smiling at nothing': () => [{ mode: 'sit', secs: 4, heart: true }],
};
const hash = (s) => [...s].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261);
export function today(p, day) {
  const h = hash(`${p.name} ${day}`), temper = Object.keys(TEMPERS)[h % 10], habit = Object.keys(HABITS)[Math.floor(h / 10) % 8], t = TEMPERS[temper];
  return {
    ...p, temper, habit, speed: Math.round(p.speed * (t.speed || 1)), idle: p.idle.map((n) => n * (t.idle || 1)),
    doze: Math.min(0.8, p.doze + (t.doze || 0)), zooms: (p.zooms || 0) + (t.zooms || 0), patience: t.patience ?? p.patience,
  };
}

const clamp = (x) => Math.min(1, Math.max(0, x));
// How a comes over. c: { a, to, secs, back }, and what b is doing meanwhile.
export const COMES = {
  stroll: { calm: true, a: (c) => [{ to: c.to, secs: c.secs }], b: (c) => [{ mode: 'sit', secs: c.secs }] },
  sneak: { calm: true, a: (c) => [{ to: c.to, secs: c.secs * 1.6 }], b: (c) => [{ mode: 'loaf', secs: c.secs * 1.6 }] },
  dash: { a: (c) => [{ to: c.to, secs: Math.max(0.5, c.secs / 4), run: 3 }], b: (c) => [{ mode: 'sit', secs: Math.max(0.5, c.secs / 4) }] },
  moonwalk: { a: (c) => [{ to: c.to, secs: c.secs, back: !c.back }], b: (c) => [{ mode: 'sit', secs: c.secs }] },
  bounce: { a: (c) => [hop(), { to: c.to, secs: c.secs * 0.7 }, hop()], b: (c) => [{ mode: 'bow', secs: c.secs * 0.7 + 0.9 }] },
  halfway: { calm: true, a: (c) => [{ to: (c.a + c.to) / 2, secs: c.secs / 2 }, { mode: 'sit', secs: 1.2 }, { to: c.to, secs: c.secs / 2 }], b: (c) => [{ mode: 'groom', secs: c.secs + 1.2 }] },
};
// What they do: a pose each, side by side or nose to nose. calm: fit for a quiet day.
export const ACTS = {
  bows: ['bow', 'bow'], spar: ['swat', 'roll'], tumble: ['roll', 'roll'], dance: ['trot', 'trot'], jump: ['hop', 'hop'], tease: ['hop', 'swat'],
  wash: ['groom', 'loaf', true], mirror: ['groom', 'groom', true], sitting: ['loaf', 'loaf', true], listen: ['sing', 'sit', true],
};
// How it ends.
export const ENDS = {
  friends: { calm: true, plan: (c) => [[{ mode: 'sit', secs: 3, back: c.back, heart: true }], [{ mode: 'sit', secs: 3, back: !c.back, heart: true }]] },
  asleep: { calm: true, plan: (c) => [[{ mode: 'nap', secs: 14, back: c.back }], [{ mode: 'nap', secs: 16, back: !c.back }]] },
  leaves: { calm: true, plan: (c) => [[{ to: c.away, secs: 3 }, { mode: 'sit', secs: 2 }], [{ mode: 'sit', secs: 3, back: !c.back }]] },
  alone: { calm: true, plan: (c) => [[{ mode: 'loaf', secs: 4, back: c.back }], [{ to: c.off, secs: 3 }, { mode: 'groom', secs: 3 }]] },
  after: { plan: (c) => [[{ to: c.off, secs: 1.6, run: 3 }, hop()], [{ to: clamp(c.off + (c.off > 0.5 ? -c.touch : c.touch)), secs: 1.8, run: 3 }, { mode: 'bow', secs: 1.5 }]] },
  cheer: { plan: (c) => [[hop(), hop(), { mode: 'sit', secs: 2, back: c.back, heart: true }], [hop(), hop(), { mode: 'sit', secs: 2, back: !c.back, heart: true }]] },
};
const act = (kind, back) => (kind === 'hop' ? [hop(0.5), hop(0.7)].map((s) => ({ ...s, back })) : kind === 'sing' ? [{ mode: 'sit', secs: 2.4, back, note: true }] : [{ mode: kind, secs: 1.6, back }]);

// One meeting. twice: they do it again with the parts swapped.
export function meeting(a, b, touch, { comes, does, twice, ends }) {
  let left = a <= b;
  if (left && b - touch < 0) left = false; else if (!left && b + touch > 1) left = true;
  const to = clamp(left ? b - touch : b + touch), c = { a, to, touch, secs: Math.max(0.8, Math.abs(to - a) * 7), back: !left, away: left ? 0 : 1, off: left ? 1 : 0 };
  const [x, y] = ACTS[does], end = ENDS[ends].plan(c);
  return [
    [...COMES[comes].a(c), ...act(x, c.back), ...(twice ? act(y, c.back) : []), ...end[0]],
    [...COMES[comes].b(c).map((s) => ({ ...s, back: left })), ...act(y, left), ...(twice ? act(x, left) : []), ...end[1]],
  ];
}
// Every kind of meeting there is, before counting who meets whom.
export const MEETINGS = Object.keys(COMES).flatMap((comes) => Object.keys(ACTS).flatMap((does) => [false, true].flatMap((twice) => Object.keys(ENDS).map((ends) => ({ comes, does, twice, ends, calm: !!(COMES[comes].calm && ACTS[does][2] && ENDS[ends].calm) })))));
// at: { [name]: place } of those free. Null when there are not two.
export function meet(at, touch, calm = false, rand = Math.random) {
  const names = Object.keys(at), pick = (l) => l[Math.floor(rand() * l.length)];
  if (names.length < 2) return null;
  const a = pick(names), b = pick(names.filter((n) => n !== a)), plans = meeting(at[a], at[b], touch, pick(MEETINGS.filter((m) => !calm || m.calm)));
  return { plans: { [a]: plans[0], [b]: plans[1] } };
}
