// Map squares explored and the optional text art. Pure functions: everything
// comes from the activity's own GPS line and splits.

export function decodePolyline(str: string | null | undefined): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  if (!str) return out;
  let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    for (const axis of [0, 1]) {
      let shift = 0, result = 0, byte;
      do { byte = str.charCodeAt(i++) - 63; result |= (byte & 0x1f) << shift; shift += 5; } while (byte >= 0x20 && i < str.length);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += d; else lon += d;
    }
    out.push([lat / 1e5, lon / 1e5]);
  }
  return out;
}

// Squares are web-map tiles at zoom 14, about 2.3 km a side in India (the squares
// explorer apps count). A line between two GPS points is walked in quarter-squares
// so a simplified line never skips one.
const Z = 1 << 14;
const tx = (lon: number) => ((lon + 180) / 360) * Z;
const ty = (lat: number) => ((1 - Math.asinh(Math.tan((lat * Math.PI) / 180)) / Math.PI) / 2) * Z;
export function squaresOf(polyline: string | null | undefined): Set<string> {
  const pts = decodePolyline(polyline).map(([la, lo]) => [tx(lo), ty(la)]);
  const out = new Set<string>();
  pts.forEach(([x, y], k) => {
    const [px, py] = k ? pts[k - 1] : [x, y];
    const n = Math.max(1, Math.ceil(Math.hypot(x - px, y - py) * 4));
    for (let s = 1; s <= n; s++) out.add(`${Math.floor(px + ((x - px) * s) / n)}:${Math.floor(py + ((y - py) * s) / n)}`);
  });
  return out;
}

const km = (a: [number, number], b: { lat: number; lon: number }) => {
  const r = Math.PI / 180, x = (b.lon - a[1]) * r * Math.cos(((a[0] + b.lat) / 2) * r), y = (b.lat - a[0]) * r;
  return Math.hypot(x, y) * 6371;
};
export const AROUND_KM = 20;
// The city an activity started in: the nearest listed city within 25 km, or none.
export function cityAt(start: [number, number] | undefined, cities: Record<string, { lat: number; lon: number }>): string | null {
  if (!start) return null;
  let best: string | null = null, d = 25;
  for (const [name, c] of Object.entries(cities)) { const k = km(start, c); if (k < d) { d = k; best = name; } }
  return best;
}
// The squares whose centre is within 20 km of the city centre: the whole to count against.
const centreIn = (key: string, c: { lat: number; lon: number }) => {
  const [x, y] = key.split(':').map(Number);
  const lon = ((x + 0.5) / Z) * 360 - 180, lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / Z))) * 180) / Math.PI;
  return km([lat, lon], c) <= AROUND_KM;
};
export function cityGrid(c: { lat: number; lon: number }): Set<string> {
  const out = new Set<string>();
  const x0 = Math.floor(tx(c.lon)), y0 = Math.floor(ty(c.lat));
  for (let dx = -12; dx <= 12; dx++) for (let dy = -12; dy <= 12; dy++) { const k = `${x0 + dx}:${y0 + dy}`; if (centreIn(k, c)) out.add(k); }
  return out;
}
// "+3 new squares · 84/530 around Pune (16%)", only when this activity added some.
export function exploreStat(before: Set<string>, mine: Set<string>, city: string, c: { lat: number; lon: number }): string | null {
  const grid = cityGrid(c);
  const fresh = [...mine].filter((k) => grid.has(k) && !before.has(k)).length;
  if (!fresh) return null;
  const all = new Set([...before, ...mine].filter((k) => grid.has(k))).size;
  return `+${fresh} new ${fresh === 1 ? 'square' : 'squares'} · ${all}/${grid.size} around ${city} (${Math.round((all / grid.size) * 100)}%)`;
}

// The route drawn in braille: 10 characters by 3 lines (20 by 12 dots), north up.
const DOT = [[0x01, 0x08], [0x02, 0x10], [0x04, 0x20], [0x40, 0x80]];
export function routeArt(polyline: string | null | undefined, cols = 10, rows = 3): string | null {
  const pts = decodePolyline(polyline);
  if (pts.length < 4) return null;
  const xs = pts.map(([la, lo]) => lo * Math.cos((la * Math.PI) / 180)), ys = pts.map(([la]) => -la);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const W = cols * 2 - 1, H = rows * 4 - 1, s = Math.max((x1 - x0) / W, (y1 - y0) / H);
  if (!(s > 0)) return null;
  const ox = (W - (x1 - x0) / s) / 2, oy = (H - (y1 - y0) / s) / 2;
  const cells = Array.from({ length: rows }, () => Array(cols).fill(0));
  const dot = (x: number, y: number) => { const cx = Math.round(x), cy = Math.round(y); cells[cy >> 2][cx >> 1] |= DOT[cy & 3][cx & 1]; };
  for (let k = 1; k < xs.length; k++) {
    const a = [(xs[k - 1] - x0) / s + ox, (ys[k - 1] - y0) / s + oy], b = [(xs[k] - x0) / s + ox, (ys[k] - y0) / s + oy];
    const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2));
    for (let t = 0; t <= n; t++) dot(a[0] + ((b[0] - a[0]) * t) / n, a[1] + ((b[1] - a[1]) * t) / n);
  }
  return cells.map((r) => r.map((v) => String.fromCharCode(0x2800 + v)).join('')).join('\n');
}

// Each full kilometre as a bar, taller when faster: "▃▅▆▇▇▆▅". Three km or more.
export function paceBars(splits: unknown): string | null {
  const p = (Array.isArray(splits) ? splits : []).filter((x: any) => Number(x?.distance) >= 950 && Number(x?.moving_time) > 0)
    .map((x: any) => Number(x.distance) / Number(x.moving_time)).slice(0, 42);
  if (p.length < 3) return null;
  const lo = Math.min(...p), hi = Math.max(...p);
  return p.map((v) => '▁▂▃▄▅▆▇█'[hi - lo < 0.05 ? 3 : Math.round(((v - lo) / (hi - lo)) * 7)]).join('');
}
