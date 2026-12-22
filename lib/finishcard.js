// The finish card: a race, the official time the runner read off the results,
// their route, and optionally their own photo. Drawn here; nothing is uploaded.
// The photo leads; the words sit small and quiet on it, in white.
export const FINISH_SIZES = { story: [1080, 1920], post: [1080, 1350] };
export const FINISH_LOOKS = [['minimal', 'Minimal'], ['serif', 'Serif'], ['wide', 'Wide'], ['bib', 'Bib'], ['receipt', 'Receipt']];

// "3:45:12", "45:12" or "1:02:03" to seconds; null when it is not a time.
export function parseTime(s) {
  const m = /^\s*(?:(\d{1,2}):)?([0-5]?\d):([0-5]\d)\s*$/.exec(s || '');
  if (!m) return null;
  const t = Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  return t > 0 ? t : null;
}
export const showTime = (t) => (t >= 3600 ? `${Math.floor(t / 3600)}:${String(Math.floor(t / 60) % 60).padStart(2, '0')}` : `${Math.floor(t / 60)}`) + `:${String(t % 60).padStart(2, '0')}`;
// Race labels round the two classic distances; pace uses the real ones.
export const exactKm = (k) => (k === 42.2 ? 42.195 : k === 21.1 ? 21.0975 : k);

// A GPX file's track (or route) points as [lat, lon].
export function gpxPoints(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  const pts = [...doc.querySelectorAll('trkpt, rtept')].map((p) => [Number(p.getAttribute('lat')), Number(p.getAttribute('lon'))]);
  return pts.filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
}

// The route as a thin line in a box, north up, longitude shrunk by latitude so it keeps its shape.
export function route(x, pts, cx, cy, box, color, width) {
  if (pts.length < 2) return;
  const k = Math.cos((pts[0][0] * Math.PI) / 180);
  const xs = pts.map((p) => p[1] * k), ys = pts.map((p) => p[0]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = box / Math.max(1e-9, maxX - minX, maxY - minY);
  const ox = cx - ((maxX - minX) * s) / 2, oy = cy - ((maxY - minY) * s) / 2;
  const at = (i) => [ox + (xs[i] - minX) * s, oy + (maxY - ys[i]) * s];
  x.save();
  x.strokeStyle = color; x.fillStyle = color; x.lineWidth = width; x.lineJoin = 'round'; x.lineCap = 'round';
  x.beginPath();
  xs.forEach((_, i) => { const [X, Y] = at(i); if (i) x.lineTo(X, Y); else x.moveTo(X, Y); });
  x.stroke();
  const [sx, sy] = at(0);
  x.beginPath(); x.arc(sx, sy, width * 1.6, 0, 7); x.fill();
  x.restore();
}

// Cover-fit the photo into the frame.
function cover(x, img, W, H) {
  const s = Math.max(W / img.width, H / img.height);
  x.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
}

function text(x, t, X, Y, font, { align = 'center', track = 0, alpha = 1, color } = {}) {
  x.save();
  x.font = font; x.textAlign = align; x.globalAlpha = alpha;
  if (color) x.fillStyle = color;
  if ('letterSpacing' in x) x.letterSpacing = `${track}px`;
  x.fillText(t, X, Y);
  x.restore();
}

// Largest size up to max at which t fits in w.
function fitSize(x, t, font, max, w) {
  let n = max;
  for (; n > 16; n -= 2) { x.font = font(n); if (x.measureText(t).width <= w) break; }
  return n;
}

// A row of stats, each a small label over its value with a smaller unit, spread across w around cx.
function stats(x, items, cx, y, w, f, s = 1) {
  const step = w / items.length;
  items.forEach(([label, value, unit], i) => {
    const mx = cx - w / 2 + step * (i + 0.5);
    text(x, label.toUpperCase(), mx, y - 62 * s, `600 ${22 * s}px ${f.body}`, { track: 3 * s, alpha: 0.75 });
    x.save();
    x.font = `600 ${50 * s}px ${f.body}`;
    const vw = x.measureText(value).width;
    x.font = `500 ${26 * s}px ${f.body}`;
    const uw = unit ? x.measureText(unit).width + 6 * s : 0;
    x.textAlign = 'left';
    x.font = `600 ${50 * s}px ${f.body}`; x.fillText(value, mx - (vw + uw) / 2, y);
    if (unit) { x.font = `500 ${26 * s}px ${f.body}`; x.globalAlpha = 0.8; x.fillText(unit, mx - (vw + uw) / 2 + vw + 6 * s, y); }
    x.restore();
  });
}

// c: { race, city, dist, km, date, time (s), bib, pts, photo (an Image or null) }.
// clear: a see-through card, to lay over a photo elsewhere. f: { body, serif, wide, cond } font families.
export function finishCard(c, look = 'minimal', size = 'story', clear = false, f = {}) {
  const [W, H] = FINISH_SIZES[size];
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const F = { body: 'system-ui, sans-serif', serif: 'Georgia, serif', wide: 'system-ui, sans-serif', cond: 'system-ui, sans-serif', ...f };
  const k = exactKm(c.km);
  const pace = c.time && k ? Math.round(c.time / k) : null;
  const paceS = pace ? `${Math.floor(pace / 60)}:${String(pace % 60).padStart(2, '0')}` : null;
  const T = showTime(c.time);
  const items = [c.km ? ['Distance', String(c.km), 'km'] : c.dist ? ['Distance', c.dist, ''] : null, ['Time', T, ''], paceS ? ['Pace', paceS, '/km'] : null].filter(Boolean);
  const where = [c.city, c.date].filter(Boolean).join('  ·  ');
  const story = size === 'story';
  const cx = W / 2;

  if (!clear) {
    if (c.photo) {
      cover(x, c.photo, W, H);
      // Just enough shade low down for white words to read on a bright photo.
      const g = x.createLinearGradient(0, H * 0.45, 0, H);
      g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    } else { x.fillStyle = '#121214'; x.fillRect(0, 0, W, H); }
  }
  x.fillStyle = '#ffffff';
  x.textBaseline = 'alphabetic';
  if (c.photo || clear) { x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 16; }
  const foot = () => text(x, c.bib && look !== 'bib' ? `Bib ${c.bib}  ·  runcal.link` : 'runcal.link', cx, H - 64, `500 24px ${F.body}`, { track: 2, alpha: 0.7 });

  if (look === 'serif') {
    // An italic name, the time in a book face, the facts in small capitals.
    const base = H - (story ? 300 : 200);
    route(x, c.pts, cx, base - (story ? 620 : 520), story ? 300 : 220, '#ffffff', 5);
    text(x, c.race, cx, base - 300, `italic 400 ${fitSize(x, c.race, (n) => `italic 400 ${n}px ${F.serif}`, 76, W - 160)}px ${F.serif}`);
    text(x, T, cx, base - 80, `400 ${fitSize(x, T, (n) => `400 ${n}px ${F.serif}`, 200, W - 160)}px ${F.serif}`);
    text(x, [c.km ? `${c.km} km` : c.dist, paceS && `${paceS} /km`, c.date].filter(Boolean).join('   ·   ').toUpperCase(), cx, base + 10, `500 24px ${F.body}`, { track: 5, alpha: 0.85 });
    foot();
    return cv;
  }

  if (look === 'wide') {
    // One wide, heavy time; everything else small and spaced out.
    const base = H - (story ? 300 : 210);
    route(x, c.pts, cx, base - (story ? 560 : 470), story ? 300 : 220, '#ffffff', 6);
    text(x, c.race.toUpperCase(), cx, base - 210, `500 ${fitSize(x, c.race.toUpperCase(), (n) => `500 ${n}px ${F.wide}`, 28, W - 200)}px ${F.wide}`, { track: 4 });
    text(x, T, cx, base - 40, `800 ${fitSize(x, T, (n) => `800 ${n}px ${F.wide}`, 150, W - 140)}px ${F.wide}`, { track: -2 });
    text(x, [c.km ? `${c.km} KM` : c.dist.toUpperCase(), paceS && `${paceS} /KM`, c.date && c.date.toUpperCase()].filter(Boolean).join('     '), cx, base + 40, `500 22px ${F.wide}`, { track: 3, alpha: 0.85 });
    foot();
    return cv;
  }

  if (look === 'bib') {
    // A race bib pinned on: the race on its band, the bib number (or distance) big, the time under it.
    const bw = story ? 800 : 760, bh = story ? 560 : 500, by = H - bh - (story ? 230 : 140);
    if (c.pts.length > 1) route(x, c.pts, cx, by - (story ? 260 : 170), story ? 320 : 200, '#ffffff', 6);
    x.save();
    x.translate(cx, by + bh / 2); x.rotate(-0.03);
    x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 40; x.shadowOffsetY = 12;
    const r = 26, L = -bw / 2, Tp = -bh / 2;
    x.fillStyle = '#fbfaf7';
    x.beginPath(); x.roundRect(L, Tp, bw, bh, r); x.fill();
    x.shadowColor = 'transparent';
    x.save(); x.beginPath(); x.roundRect(L, Tp, bw, bh, r); x.clip();
    x.fillStyle = '#17694c'; x.fillRect(L, Tp, bw, 104);
    x.restore();
    text(x, c.race.toUpperCase(), 0, Tp + 68, `700 ${fitSize(x, c.race.toUpperCase(), (n) => `700 ${n}px ${F.body}`, 36, bw - 160)}px ${F.body}`, { track: 3, color: '#ffffff' });
    x.fillStyle = '#d9d5cc';
    for (const [px, py] of [[L + 34, Tp + 140], [-L - 34, Tp + 140], [L + 34, -Tp - 34], [-L - 34, -Tp - 34]]) { x.beginPath(); x.arc(px, py, 11, 0, 7); x.fill(); }
    const big = c.bib || (c.km ? `${c.km}K` : c.dist);
    text(x, big, 0, Tp + 104 + (bh - 104) * 0.62, `800 ${fitSize(x, big, (n) => `800 ${n}px ${F.cond}`, 240, bw - 160)}px ${F.cond}`, { color: '#141414' });
    text(x, [T, paceS && `${paceS} /km`, c.bib && (c.km ? `${c.km} km` : c.dist)].filter(Boolean).join('   ·   '), 0, -Tp - 46, `600 30px ${F.body}`, { color: '#141414', track: 1 });
    x.restore();
    text(x, [c.date, 'runcal.link'].filter(Boolean).join('  ·  '), cx, H - 64, `500 24px ${F.body}`, { track: 2, alpha: 0.7 });
    return cv;
  }

  // Minimal: the route, where and when, the name, then a row of stats.
  const sy = H - (story ? 250 : 170);
  route(x, c.pts, cx, sy - (story ? 520 : 420), story ? 320 : 240, '#ffffff', 6);
  if (where) text(x, where.toUpperCase(), cx, sy - 230, `500 22px ${F.body}`, { track: 4, alpha: 0.8 });
  text(x, c.race, cx, sy - 172, `700 ${fitSize(x, c.race, (n) => `700 ${n}px ${F.body}`, 48, W - 160)}px ${F.body}`);
  stats(x, items, cx, sy, Math.min(W - 160, items.length * 270), F);
  foot();
  return cv;
}
