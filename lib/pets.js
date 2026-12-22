// The animals in the header: who they are, and when each one wants something.
// every: minutes until it wants that again. loves: what it asks for first.
// speed: px a second. idle: seconds it stays put. doze: how often a rest turns into sleep.
export const NEEDS = ['food', 'water', 'pet', 'play'];
export const PETS = [
  {
    name: 'Adrak', kind: 'cat', about: 'ginger cat, always hungry', coat: ['#e8944a', '#c56f2b', '#fbe6cf'], eye: '#23202a', w: 36,
    every: { food: 6, water: 25, pet: 30, play: 60 }, loves: 'food', speed: 34, idle: [8, 18], doze: 0.25, rest: 'sit', eatsAnyway: true,
    says: { food: 'Hungry. Again.', water: 'A little water?', pet: 'Chin scratch, please.', play: 'Fine, one game.', ok: 'Is it dinner yet?', petted: 'Purring.', nap: 'Dreaming of fish.' },
  },
  {
    name: 'Laddoo', kind: 'dog', about: 'golden retriever, loves everyone', coat: ['#e2a94f', '#b97a2b', '#f9e6bd'], eye: '#2b211c', w: 44,
    every: { food: 25, water: 20, pet: 4, play: 10 }, loves: 'pet', speed: 60, idle: [5, 11], doze: 0.08, rest: 'sit', eatsAnyway: true, follows: true,
    says: { food: 'Food? Food!', water: 'All that running. Water?', pet: 'Pet me! Please!', play: 'Throw it! Throw it!', ok: 'Best day ever.', petted: 'Tail at full speed.', nap: 'Paws still running.' },
  },
  {
    name: 'Elaichi', kind: 'cat', about: 'grey cat, shy and sleepy', coat: ['#9aa3b2', '#707a8c', '#eef1f6'], eye: '#23202a', w: 36,
    every: { food: 40, water: 30, pet: 60, play: 120 }, loves: 'water', speed: 22, idle: [16, 34], doze: 0.6, rest: 'loaf', patience: 3,
    says: { food: 'A small bite, perhaps.', water: 'Fresh water, please.', pet: 'You may pet me. Briefly.', play: 'If you insist.', ok: 'Quiet is nice.', petted: 'A slow blink.', enough: 'That is enough.', full: 'No, thank you.', nap: 'Do not disturb.' },
  },
  {
    name: 'Mirch', kind: 'cat', about: 'black and white cat, full of mischief', coat: ['#4a4754', '#35323e', '#f4f1ea'], eye: '#ffd76a', w: 36,
    every: { food: 30, water: 35, pet: 45, play: 5 }, loves: 'play', speed: 70, idle: [4, 10], doze: 0.05, rest: 'sit', zooms: 0.35,
    says: { food: 'Snack, then chaos.', water: 'Water. Quickly.', pet: 'Catch me first.', play: 'Yarn. Now.', ok: 'Plotting something.', petted: 'Pretends not to like it.', full: 'Too busy to eat.', nap: 'Recharging.' },
  },
];
const MIN = 6e4;

// saved: { [name]: { food, water, pet, play: when it last had it, nap } }, or nothing on a first visit.
// Back after a long while, each asks for what it loves, not for everything at once.
export function wake(saved, now, rand = Math.random) {
  return Object.fromEntries(PETS.map((p, i) => {
    const was = saved?.[p.name] || {}, s = { nap: was.nap === true };
    for (const n of NEEDS) {
      const every = p.every[n] * MIN, t = was[n];
      const known = Number.isFinite(t) && t <= now;
      s[n] = known && (now - t < every || n === p.loves) ? t
        : n === p.loves ? now - every + (i + 1) * 0.3 * MIN // first visit: one after the other
          : now - every * (0.2 + rand() * 0.5);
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

// Nobody came: it stops asking, and tries again in three minutes.
export const giveUp = (p, s, need, now) => ({ ...s, [need]: now - (p.every[need] - 3) * MIN });
// A fussy one turns down a meal when it has just had one.
export const turnsDown = (p, s, need, now) => !p.eatsAnyway && (need === 'food' || need === 'water') && now - s[need] < p.every[need] * MIN * 0.3;
