// The two drawings on /routes/: a year's running laid down the country, and every
// route drawing itself on one picture. Nothing here reads or sends anything.
import { kindOf } from './wrap.js';

// Where so many km gets you along the stops of data/journey.json, each with its km from the first.
export function whereAt(km, stops) {
  const end = stops[stops.length - 1], i = stops.findIndex((s) => s.km > km);
  if (i < 0) return { at: end, next: null, lat: end.lat, lon: end.lon };
  const at = stops[i - 1], next = stops[i], k = (km - at.km) / (next.km - at.km);
  return { at, next, lat: at.lat + (next.lat - at.lat) * k, lon: at.lon + (next.lon - at.lon) * k };
}

// Runs over the same ground, most often first: the same start, finish and length, and each line never
// far from the other. runs: [{ started_at, distance_m, moving_time_s, pts }]. Either way round counts.
const NEAR = 120, ENDS = 250, LENGTH = 0.05, TIMES = 3;
const flat = (pts) => { const [la, lo] = pts[0], c = Math.cos((la * Math.PI) / 180); return (p) => [(p[1] - lo) * 111320 * c, (p[0] - la) * 111320]; };
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function toLine(p, line) {
  let best = Infinity;
  for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]], dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    const k = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / l)) : 0;
    best = Math.min(best, gap(p, [a[0] + dx * k, a[1] + dy * k]));
    if (best <= NEAR) return best;
  }
  return best;
}
// 40 points evenly along the line, so a long straight with two points on it is checked too.
function evenly(line) {
  const at = [0];
  for (let i = 1; i < line.length; i++) at.push(at[i - 1] + gap(line[i - 1], line[i]));
  let i = 1;
  return Array.from({ length: 40 }, (_, n) => {
    const d = (at[at.length - 1] * n) / 39;
    while (i < at.length - 1 && at[i] < d) i += 1;
    const k = at[i] > at[i - 1] ? (d - at[i - 1]) / (at[i] - at[i - 1]) : 0;
    return [line[i - 1][0] + (line[i][0] - line[i - 1][0]) * k, line[i - 1][1] + (line[i][1] - line[i - 1][1]) * k];
  });
}
export function regulars(runs) {
  const groups = [];
  for (const r of [...runs].sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at))) {
    const m = Number(r.distance_m), s = Number(r.moving_time_s);
    if (!(m >= 1000) || !(s > 0) || r.pts.length < 2) continue;
    const run = { at: r.started_at, m, pace: s / (m / 1000) };
    const home = groups.find((g) => {
      if (Math.abs(m - g.m) > g.m * LENGTH) return false;
      const line = r.pts.map(g.xy), [a, z] = [line[0], line[line.length - 1]], [A, Z] = [g.line[0], g.line[g.line.length - 1]];
      if (!((gap(a, A) <= ENDS && gap(z, Z) <= ENDS) || (gap(a, Z) <= ENDS && gap(z, A) <= ENDS))) return false;
      return g.even.every((p) => toLine(p, line) <= NEAR) && evenly(line).every((p) => toLine(p, g.line) <= NEAR);
    });
    if (home) { home.runs.push(run); continue; }
    const xy = flat(r.pts), line = r.pts.map(xy);
    groups.push({ m, xy, line, even: evenly(line), runs: [run] });
  }
  return groups.filter((g) => g.runs.length >= TIMES).sort((a, b) => b.runs.length - a.runs.length).map(({ line, runs: all }) => {
    const best = all.reduce((x, y) => (y.pace < x.pace ? y : x)), last = all[all.length - 1];
    return { line, runs: all, best, last, km: all.reduce((s, r) => s + r.m, 0) / all.length / 1000, rank: all.filter((r) => r.pace < last.pace).length + 1 };
  });
}

export const WALL = [1080, 1350];
const COLOR = { run: '#ff6b3d', ride: '#7ea7ff', walk: '#4cc38a', swim: '#5cc8e8' };
const PAD = 72, TOP = 250, FOOT = 130, KEEP = 90;

// routes: [{ type, pts: [[lat, lon], ...] }]. Each keeps its own shape, north up, in its own
// cell of the grid that gives the biggest cells. No map and no place under any of them.
export function wallOf(routes) {
  const shapes = routes.map((r) => {
    const step = Math.max(1, Math.ceil(r.pts.length / KEEP));
    const pts = r.pts.filter((_, i) => i % step === 0 || i === r.pts.length - 1);
    if (pts.length < 2) return null;
    const c = Math.cos((pts[0][0] * Math.PI) / 180), xs = pts.map((p) => p[1] * c), ys = pts.map((p) => -p[0]);
    const x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, box = Math.max(w, h);
    if (box < 1e-4) return null; // about ten metres: a treadmill or a track that never moved
    const p = xs.map((x, i) => [(x - x0 + (box - w) / 2) / box, (ys[i] - y0 + (box - h) / 2) / box]);
    const at = [0];
    for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
    return { p, at, len: at[at.length - 1], color: COLOR[kindOf(r.type)] || COLOR.run };
  }).filter(Boolean);
  const n = shapes.length, [W, H] = WALL, w = W - 2 * PAD, h = H - TOP - FOOT;
  let cols = 1, cell = 0;
  for (let c = 1; c <= n; c++) { const s = Math.min(w / c, h / Math.ceil(n / c)); if (s > cell) { cell = s; cols = c; } }
  const left = (W - cols * cell) / 2, top = TOP + (h - Math.ceil(n / cols) * cell) / 2;
  shapes.forEach((s, i) => { s.x = left + (i % cols) * cell; s.y = top + Math.floor(i / cols) * cell; });
  return { shapes, cell };
}

// The picture k of the way through (0 to 1): the routes set off one after another and each
// draws at a steady speed behind a bright dot. At 1 it is the finished picture.
export function paintWall(x, wall, k, sub = '') {
  const [W, H] = WALL, { shapes, cell } = wall, n = shapes.length, inner = cell * 0.76, gap = cell * 0.12;
  const font = (px, weight) => `${weight} ${px}px "Bricolage Grotesque", "Inter Tight", system-ui, sans-serif`;
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  x.lineJoin = 'round'; x.lineCap = 'round';
  x.lineWidth = Math.max(2, Math.min(9, cell * 0.028));
  let done = 0;
  shapes.forEach((s, i) => {
    const t = Math.min(1, Math.max(0, (k - (i / n) * 0.6) / 0.4));
    if (t === 1) done += 1;
    if (t <= 0) return;
    const X = (p) => s.x + gap + p[0] * inner, Y = (p) => s.y + gap + p[1] * inner, upto = s.len * t;
    let head = s.p[0];
    x.strokeStyle = s.color; x.beginPath(); x.moveTo(X(head), Y(head));
    for (let j = 1; j < s.p.length; j++) {
      if (s.at[j] <= upto) head = s.p[j];
      else {
        const [a, b] = [s.p[j - 1], s.p[j]], f = (upto - s.at[j - 1]) / (s.at[j] - s.at[j - 1]);
        head = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      }
      x.lineTo(X(head), Y(head));
      if (s.at[j] > upto) break;
    }
    x.stroke();
    if (t < 1) {
      x.fillStyle = s.color; x.globalAlpha = 0.35; x.beginPath(); x.arc(X(head), Y(head), x.lineWidth * 2.6, 0, 7); x.fill();
      x.fillStyle = '#fff'; x.globalAlpha = 1; x.beginPath(); x.arc(X(head), Y(head), x.lineWidth * 1.1, 0, 7); x.fill();
    }
  });
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  x.fillStyle = '#f6f5f1'; x.font = font(120, 800);
  x.fillText(String(done), PAD, 168);
  const wide = x.measureText(String(done)).width;
  x.font = font(46, 700); x.fillText(done === 1 ? 'route' : 'routes', PAD + wide + 20, 168);
  x.fillStyle = '#8a9098'; x.font = font(32, 500);
  if (sub) x.fillText(sub, PAD, 218);
  x.fillText('runcal.link/routes', PAD, H - 62);
}
