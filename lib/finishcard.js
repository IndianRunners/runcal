// The finish card: a race, the official time the runner read off the results,
// their route, and optionally their own photo. Drawn here; nothing is uploaded.
// The photo leads; the words sit small and quiet on it, in white.
export const FINISH_SIZES = { story: [1080, 1920], post: [1080, 1350] };
export const FINISH_LOOKS = [['big', 'Big'], ['message', 'Message'], ['bars', 'Pace bars'], ['route', 'Route'], ['tally', 'Tally'], ['corners', 'Corners'], ['minimal', 'Minimal'], ['serif', 'Serif'], ['wide', 'Wide'], ['bib', 'Bib'], ['receipt', 'Receipt']];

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

// Pace between one split and the next, from cumulative times.
export const legs = (splits = []) => splits.map((s, i) => ({ km: s.km, pace: Math.round((s.time - (splits[i - 1]?.time || 0)) / (s.km - (splits[i - 1]?.km || 0))) }));

// The looks this result has enough for: no bars without splits, no route without a route.
export const looksFor = (c) => FINISH_LOOKS.filter(([k]) => (k === 'bars' ? (c.splits || []).length > 1 : k === 'route' ? c.pts.length > 1 : k === 'tally' ? c.km >= 1 : true));

const isDark = (hex) => [1, 3, 5].reduce((n, i, j) => n + parseInt(hex.slice(i, i + 2), 16) * [0.3, 0.59, 0.11][j], 0) < 110;

// Only what was drawn, for a small preview: the empty part of a see-through card is cut off.
export function trim(cv) {
  const { width: w, height: h } = cv, d = cv.getContext('2d').getImageData(0, 0, w, h).data;
  let l = w, r = 0, t = h, b = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
  if (r < l) return cv;
  const out = document.createElement('canvas');
  out.width = r - l + 1; out.height = b - t + 1;
  out.getContext('2d').drawImage(cv, -l, -t);
  return out;
}

// c: { race, city, dist, km, date, time (s), bib, pts, photo (an Image or null), ink (#rrggbb), and when known day, at, elev, splits, say }.
// clear: a see-through card, to lay over a photo elsewhere. f: { body, serif, wide, cond } font families.
export function finishCard(c, look = 'minimal', size = 'story', clear = false, f = {}, zoom = 1) {
  const [W, H] = FINISH_SIZES[size];
  const cv = document.createElement('canvas');
  cv.width = W * zoom; cv.height = H * zoom;
  const x = cv.getContext('2d'), ink = c.ink || '#ffffff', dark = isDark(ink);
  x.scale(zoom, zoom);
  const F = { body: 'system-ui, sans-serif', serif: 'Georgia, serif', wide: 'system-ui, sans-serif', cond: 'system-ui, sans-serif', mono: 'ui-monospace, Menlo, Consolas, "Roboto Mono", monospace', ...f };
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
      const g = x.createLinearGradient(0, H * 0.45, 0, H), v = dark ? 255 : 0;
      g.addColorStop(0, `rgba(${v},${v},${v},0)`); g.addColorStop(1, `rgba(${v},${v},${v},.5)`);
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    } else { x.fillStyle = dark ? '#fbfaf7' : '#121214'; x.fillRect(0, 0, W, H); }
  }
  x.fillStyle = ink;
  x.textBaseline = 'alphabetic';
  if ((c.photo || clear) && !dark) { x.shadowColor = 'rgba(0,0,0,.35)'; x.shadowBlur = 16; }
  const foot = () => c.bare || text(x, c.bib && look !== 'bib' ? `Bib ${c.bib}  ·  runcal.link` : 'runcal.link', cx, H - 64, `500 24px ${F.body}`, { track: 2, alpha: 0.7 });

  const dist = c.km ? `${c.km} km` : c.dist, per = paceS && `${paceS} /km`, up = c.elev ? `${c.elev} m up` : null;
  const low = H - (story ? 320 : 210), small = (list, y) => text(x, list.filter(Boolean).join('     ').toUpperCase(), cx, y, `500 24px ${F.wide}`, { track: 1 });

  if (look === 'big') {
    // A poster: each line stretched to the same width, whatever it says.
    const w = 760, lines = [c.day, dist, per].filter(Boolean).map((t) => t.toUpperCase());
    const sizes = lines.map((t) => { x.font = `800 100px ${F.wide}`; return Math.min(190, (100 * w) / x.measureText(t).width); });
    let y = low - 70;
    for (let i = lines.length - 1; i >= 0; i--) { text(x, lines[i], cx, y, `800 ${sizes[i]}px ${F.wide}`); y -= sizes[i] * 0.72 + 26; }
    small([T, up], low);
    foot();
    return cv;
  }

  if (look === 'message') {
    // A text sent about it: the runner's words, or the run itself.
    const font = `500 54px ${F.body}`, rows = [''];
    x.font = font;
    for (const word of ((c.say || '').trim() || [dist, per].filter(Boolean).join(', ')).split(/\s+/)) { const l = rows.at(-1); if (l && x.measureText(`${l} ${word}`).width > 680) rows.push(word); else rows[rows.length - 1] = l ? `${l} ${word}` : word; }
    const w = Math.min(860, Math.max(...rows.map((r) => x.measureText(r).width)) + 100), h = rows.length * 68 + 56, L = cx - w / 2, top = low - 70 - h;
    x.save();
    x.fillStyle = '#17694c';
    x.beginPath(); x.roundRect(L, top, w, h, 52); x.fill();
    x.shadowColor = 'transparent';
    x.beginPath(); x.moveTo(L + w - 70, top + h - 2); x.quadraticCurveTo(L + w - 20, top + h - 4, L + w - 24, top + h - 46); x.quadraticCurveTo(L + w - 8, top + h + 10, L + w + 18, top + h + 14); x.quadraticCurveTo(L + w - 34, top + h + 22, L + w - 70, top + h - 2); x.fill();
    rows.forEach((r, i) => text(x, r, L + 50, top + 80 + i * 68, font, { align: 'left', color: '#ffffff' }));
    x.restore();
    text(x, [`Ran ${dist}`, c.at || c.date].filter(Boolean).join(', '), L + w - 16, low - 14, `500 28px ${F.body}`, { align: 'right', alpha: 0.85 });
    foot();
    return cv;
  }

  if (look === 'bars') {
    // One bar per split: the longer the bar, the faster it was.
    const all = legs(c.splits), fast = Math.min(...all.map((l) => l.pace)), slow = Math.max(...all.map((l) => l.pace)), step = 58, top = low - 60 - all.length * step;
    text(x, 'KM', 190, top - 10, `600 24px ${F.wide}`, { align: 'left', alpha: 0.8 });
    text(x, 'PACE', 310, top - 10, `600 24px ${F.wide}`, { align: 'left', alpha: 0.8 });
    all.forEach((l, i) => {
      const y = top + (i + 1) * step;
      text(x, String(l.km), 190, y, `700 32px ${F.wide}`, { align: 'left' });
      text(x, showTime(l.pace), 310, y, `700 32px ${F.wide}`, { align: 'left' });
      x.fillRect(480, y - 28, 410 * (slow === fast ? 1 : 0.35 + (0.65 * (slow - l.pace)) / (slow - fast)), 32);
    });
    small([dist, T, per], low);
    foot();
    return cv;
  }

  if (look === 'route') {
    // The route as large as it goes, the distance under it.
    const box = story ? 640 : 560;
    route(x, c.pts, cx, low - 230 - box / 2, box, ink, 9);
    text(x, dist.toUpperCase(), cx, low - 60, `800 ${fitSize(x, dist.toUpperCase(), (n) => `800 ${n}px ${F.wide}`, 96, 760)}px ${F.wide}`);
    small([per, T, up], low);
    foot();
    return cv;
  }

  if (look === 'tally') {
    // One stroke for every whole kilometre, in fives, a little uneven as a hand would.
    const n = Math.floor(c.km), rowsOf = Math.ceil(n / 25), wob = (i) => Math.sin(i * 12.9) * 5;
    x.save();
    x.strokeStyle = ink; x.lineWidth = 9; x.lineCap = 'round';
    const line = (a, b, d, e) => { x.beginPath(); x.moveTo(a, b); x.lineTo(d, e); x.stroke(); };
    for (let r = 0; r < rowsOf; r++) {
      const count = Math.min(25, n - r * 25), groups = Math.ceil(count / 5), y = low - 130 - (rowsOf - r) * 140, w = groups * 150 - 36 - (count % 5 ? (4 - (count % 5)) * 28 : 0);
      for (let i = 0; i < count; i++) {
        const g = cx - w / 2 + Math.floor(i / 5) * 150 + 10, j = i % 5, q = wob(r * 25 + i);
        if (j === 4) line(g - 18, y + 84 + q, g + 104, y + 18 - q); else line(g + j * 28 + q, y, g + j * 28 - q, y + 100 + q);
      }
    }
    x.restore();
    const under = [c.day?.toLowerCase(), dist].filter(Boolean).join(', ');
    text(x, under, cx, low - 60, `italic 400 ${fitSize(x, under, (m) => `italic 400 ${m}px ${F.serif}`, 84, 800)}px ${F.serif}`);
    text(x, [T, per].filter(Boolean).join(', '), cx, low, `italic 400 44px ${F.serif}`, { alpha: 0.85 });
    foot();
    return cv;
  }

  if (look === 'corners') {
    // Typed small at the two edges, so the photo keeps the middle.
    const font = `500 34px ${F.mono}`, left = [c.at, c.day, c.date, c.city].filter(Boolean), right = [dist, per, T, up].filter(Boolean), edge = c.bare ? 270 : 90; // closer together in a preview, to be read
    left.forEach((t, i) => text(x, t.toLowerCase(), edge, low - (left.length - 1 - i) * 48, font, { align: 'left' }));
    right.forEach((t, i) => text(x, t.toLowerCase(), W - edge, low - (right.length - 1 - i) * 48, font, { align: 'right' }));
    foot();
    return cv;
  }

  if (look === 'serif') {
    // An italic name, the time in a book face, the facts in small capitals.
    const base = H - (story ? 300 : 200);
    route(x, c.pts, cx, base - (story ? 620 : 520), story ? 300 : 220, ink, 5);
    text(x, c.race, cx, base - 300, `italic 400 ${fitSize(x, c.race, (n) => `italic 400 ${n}px ${F.serif}`, 76, W - 160)}px ${F.serif}`);
    text(x, T, cx, base - 80, `400 ${fitSize(x, T, (n) => `400 ${n}px ${F.serif}`, 200, W - 160)}px ${F.serif}`);
    text(x, [c.km ? `${c.km} km` : c.dist, paceS && `${paceS} /km`, c.date].filter(Boolean).join('   ·   ').toUpperCase(), cx, base + 10, `500 24px ${F.body}`, { track: 5, alpha: 0.85 });
    foot();
    return cv;
  }

  if (look === 'wide') {
    // One wide, heavy time; everything else small and spaced out.
    const base = H - (story ? 300 : 210);
    route(x, c.pts, cx, base - (story ? 560 : 470), story ? 300 : 220, ink, 6);
    text(x, c.race.toUpperCase(), cx, base - 210, `500 ${fitSize(x, c.race.toUpperCase(), (n) => `500 ${n}px ${F.wide}`, 28, W - 200)}px ${F.wide}`, { track: 4 });
    text(x, T, cx, base - 40, `800 ${fitSize(x, T, (n) => `800 ${n}px ${F.wide}`, 150, W - 140)}px ${F.wide}`, { track: -2 });
    text(x, [c.km ? `${c.km} KM` : c.dist.toUpperCase(), paceS && `${paceS} /KM`, c.date && c.date.toUpperCase()].filter(Boolean).join('     '), cx, base + 40, `500 22px ${F.wide}`, { track: 3, alpha: 0.85 });
    foot();
    return cv;
  }

  if (look === 'bib') {
    // A race bib pinned on: the race on its band, the bib number (or distance) big, the time under it.
    const bw = story ? 800 : 760, bh = story ? 560 : 500, by = H - bh - (story ? 230 : 140);
    if (c.pts.length > 1) route(x, c.pts, cx, by - (story ? 260 : 170), story ? 320 : 200, ink, 6);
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
  route(x, c.pts, cx, sy - (story ? 520 : 420), story ? 320 : 240, ink, 6);
  if (where) text(x, where.toUpperCase(), cx, sy - 230, `500 22px ${F.body}`, { track: 4, alpha: 0.8 });
  text(x, c.race, cx, sy - 172, `700 ${fitSize(x, c.race, (n) => `700 ${n}px ${F.body}`, 48, W - 160)}px ${F.body}`);
  stats(x, items, cx, sy, Math.min(W - 160, items.length * 270), F);
  foot();
  return cv;
}
