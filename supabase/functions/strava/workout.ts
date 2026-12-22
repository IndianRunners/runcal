// A speed session, read from the laps the runner's own watch recorded: "6 × 800 m · 3:12 average".
// Reps are three or more laps of one length with slower laps between them. Anything less sure says nothing.
const LENGTHS = [200, 300, 400, 500, 600, 800, 1000, 1200, 1600, 2000, 3000, 5000];
type Lap = { m: number; s: number; v: number };
export type Session = { label: string; each: number; reps: number[]; byTime: boolean };

const clock = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const spread = (a: number[]) => (Math.max(...a) - Math.min(...a)) / mean(a);
const byLength = (l: Lap) => LENGTHS.find((n) => Math.abs(l.m - n) <= n * 0.03) ?? null;
const byTime = (l: Lap) => { const n = Math.round(l.s / 15) * 15; return n >= 30 && n <= 1200 && Math.abs(l.s - n) <= 1 ? n : null; };

// The biggest set of reps when the laps are sorted this way.
function setOf(laps: Lap[], key: (l: Lap) => number | null): { n: number; reps: Lap[] } | null {
  let best: { n: number; reps: Lap[] } | null = null;
  for (const n of new Set(laps.map(key).filter((k): k is number => k !== null))) {
    const top = Math.max(...laps.filter((l) => key(l) === n).map((l) => l.v)) * 0.85;
    const at = laps.flatMap((l, i) => (key(l) === n && l.v > top ? [i] : []));
    const rested = at.slice(1).every((i, k) => {
      const between = laps.slice(at[k] + 1, i);
      // A watch that laps every km by itself is not a session, however uneven the kilometres.
      return between.length > 0 && between.every((l) => l.v <= top && !(l.m >= 970 && byLength(l) === byLength(laps[i])));
    });
    if (at.length >= 3 && rested && at.length > (best?.reps.length ?? 0)) best = { n, reps: at.map((i) => laps[i]) };
  }
  return best;
}

export function sessionOf(raw: unknown): Session | null {
  const laps: Lap[] = (Array.isArray(raw) ? raw : []).map((l: any) => {
    const m = Number(l?.distance) || 0, all = Number(l?.elapsed_time) || 0;
    return { m, s: Number(l?.moving_time) || all, v: all > 0 ? m / all : 0 };
  });
  const d = setOf(laps, byLength), t = setOf(laps, byTime);
  // Set by distance or by time: whichever the watch kept to more exactly.
  const timed = t && (!d || t.reps.length > d.reps.length || (t.reps.length === d.reps.length && spread(t.reps.map((l) => l.s)) < spread(d.reps.map((l) => l.m))));
  const set = timed ? t : d;
  if (!set) return null;
  const size = timed ? (set.n % 60 ? (set.n < 60 ? `${set.n} s` : `${clock(set.n)} min`) : `${set.n / 60} min`) : set.n >= 1000 ? `${set.n / 1000} km` : `${set.n} m`;
  // Seconds a rep, or seconds a km when the reps were timed.
  const reps = set.reps.map((l) => (timed ? l.s / (l.m / 1000) : l.s));
  return { label: `${set.reps.length} × ${size}`, each: Math.round(mean(reps)), reps, byTime: Boolean(timed) };
}

// How the session starts in the block; the last time it was run is found by this.
export const sessionHead = (s: Session) => `⏱️ ${s.label} · `;

// last: the block under the same session last time, and its day.
export function sessionLine(s: Session, last: { line: string; startedAt: string } | null = null): string {
  const was = last?.line.split('\n').find((l) => l.startsWith(sessionHead(s)))?.slice(sessionHead(s).length).match(/^(\d+):(\d\d)/);
  const quicker = was ? Number(was[1]) * 60 + Number(was[2]) - s.each : 0;
  const day = last ? new Date(Date.parse(last.startedAt) + 330 * 60000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) : '';
  const gap = Math.ceil(Math.max(...s.reps) - Math.min(...s.reps)), final = s.reps[s.reps.length - 1];
  const say = quicker > 0 ? `${quicker} s ${s.byTime ? 'a km' : 'a rep'} quicker than on ${day}`
    : s.reps.every((r, i) => i === 0 || r < s.reps[i - 1]) ? 'each one faster than the last'
    : s.reps.every((r, i) => i === s.reps.length - 1 || final < r) ? 'the last one fastest'
    : !s.byTime && gap <= s.each * 0.03 ? `all within ${gap} s` : null;
  return `${sessionHead(s)}${clock(s.each)}${s.byTime ? '/km' : ''} average${say ? ` · ${say}` : ''}`;
}
