// Two numbers drawn from a runner's own activities on /routes/. Nothing here reads or sends anything.
import { kindOf } from './wrap.js';
import { RUN_TYPES } from './plan.js';
import { istDay } from './dates.js';

// Web-map squares at zoom 16: about half a kilometre across in India.
const N = 2 ** 16, VIEW = 41;
const at = ([lat, lon]) => { const r = (lat * Math.PI) / 180; return [((lon + 180) / 360) * N, ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * N]; };

// Every square a route passes through. Strava's line has few points, so the way between two is walked too.
export function squaresOf(pts) {
  const out = new Set(), p = pts.map(at);
  p.forEach((b, i) => {
    const a = p[i - 1] || b, d = Math.hypot(b[0] - a[0], b[1] - a[1]), steps = d > 20 ? 0 : Math.ceil(d * 10); // about 10 km apart: a gap in the recording, not a road
    for (let k = steps ? 1 : 0; k <= steps; k++) { const f = steps ? k / steps : 1; out.add(`${Math.floor(a[0] + (b[0] - a[0]) * f)},${Math.floor(a[1] + (b[1] - a[1]) * f)}`); }
  });
  return out;
}

// routes: [{ type, started_at, pts }]. On foot and outdoors only. cells: the busiest part, from its own corner,
// each [x, y, fresh, in the biggest full block]. fresh: first reached in the last 30 days.
export function groundOf(routes, now = Date.now()) {
  const first = new Map(), visits = new Map();
  for (const r of routes) {
    if (r.type === 'VirtualRun' || !['run', 'walk'].includes(kindOf(r.type))) continue;
    const t = Date.parse(r.started_at);
    for (const s of squaresOf(r.pts)) { first.set(s, Math.min(t, first.get(s) ?? t)); visits.set(s, (visits.get(s) || 0) + 1); }
  }
  if (!first.size) return null;
  const all = [...first].map(([s, t]) => [...s.split(',').map(Number), now - t < 30 * 864e5]);
  // The biggest block with every square covered.
  const size = new Map(); let block = { n: 0 };
  for (const [x, y] of [...all].sort((a, b) => a[1] - b[1] || a[0] - b[0])) {
    const n = 1 + Math.min(...[[1, 0], [0, 1], [1, 1]].map(([i, j]) => size.get(`${x - i},${y - j}`) || 0));
    size.set(`${x},${y}`, n);
    if (n > block.n) block = { n, x, y };
  }
  const [hx, hy] = [...visits].reduce((a, b) => (b[1] > a[1] ? b : a))[0].split(',').map(Number), half = (VIEW - 1) / 2;
  const near = all.filter(([x, y]) => Math.abs(x - hx) <= half && Math.abs(y - hy) <= half);
  const x0 = Math.min(...near.map((c) => c[0])), y0 = Math.min(...near.map((c) => c[1]));
  return {
    total: all.length, fresh: all.filter((c) => c[2]).length, block: block.n, away: all.length - near.length,
    w: Math.max(...near.map((c) => c[0])) - x0 + 1, h: Math.max(...near.map((c) => c[1])) - y0 + 1,
    cells: near.map(([x, y, f]) => [x - x0, y - y0, f, x <= block.x && x > block.x - block.n && y <= block.y && y > block.y - block.n]),
  };
}

// The Eddington number: the biggest n with n days of at least n km run. need: days of n + 1 km still to go.
export function numberOf(acts) {
  const day = {};
  for (const a of acts) if (RUN_TYPES.includes(a.sport_type)) { const d = istDay(a.started_at); day[d] = (day[d] || 0) + Number(a.distance_m || 0) / 1000; }
  const kms = Object.values(day), days = (km) => kms.filter((k) => k >= km).length;
  let n = 0;
  while (days(n + 1) >= n + 1) n += 1;
  return { n, need: n + 1 - days(n + 1) };
}
