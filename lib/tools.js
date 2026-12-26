// The sums behind the runner tools at /pace/, /predict/, /timer/ and /race-morning/.

// Pete Riegel's formula: time grows a little faster than distance.
export const predict = (seconds, fromKm, toKm) => seconds * (toKm / fromKm) ** 1.06;

// Even-pace marks: every km to 10 km, every 5 km beyond, then the finish.
export function marks(total, km) {
  const step = km > 10 ? 5 : 1;
  const out = [];
  for (let k = step; k < km - 0.05; k += step) out.push({ km: k, s: (total / km) * k });
  return [...out, { km, s: total, finish: true }];
}

// Where a run-walk session stands after some seconds. It ends on the last run, not on a walk.
export function phaseAt(at, { run, walk, rounds }) {
  const whole = rounds * run + (rounds - 1) * walk;
  if (at >= whole) return { kind: 'done', left: 0, round: rounds, whole };
  const round = Math.floor(at / (run + walk));
  const into = at - round * (run + walk);
  return into < run
    ? { kind: 'run', left: run - into, round: round + 1, whole }
    : { kind: 'walk', left: run + walk - into, round: round + 1, whole };
}

// Race morning worked back from the gun. Minutes in, clock times out; dayBefore when it falls before midnight.
export function morning(start, { early, travel, ready, food }) {
  const [h, m] = start.split(':').map(Number);
  const gun = h * 60 + m;
  const leave = gun - early - travel;
  const eat = gun - food;
  const wake = Math.min(leave - ready, eat);
  const at = (t, what) => {
    const day = ((t % 1440) + 1440) % 1440;
    return { what, t, dayBefore: t < 0, clock: `${String(Math.floor(day / 60)).padStart(2, '0')}:${String(day % 60).padStart(2, '0')}` };
  };
  return [at(wake, 'Wake up'), at(eat, 'Eat'), at(leave, 'Leave home'), at(gun - early, 'Be at the venue'), at(gun, 'Start')].sort((a, b) => a.t - b.t);
}
