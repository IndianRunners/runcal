// The finish card: a race, the official time the runner read off the results,
// their route, and optionally their own photo. Drawn here; nothing is uploaded.
export const FINISH_SIZES = { story: [1080, 1920], post: [1080, 1350] };
export const FINISH_LOOKS = [['clean', 'Clean'], ['bold', 'Bold'], ['print', 'Print'], ['overlay', 'Overlay']];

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

// The route scaled into a box, north up, longitude shrunk by latitude so it keeps its shape.
function route(x, pts, bx, by, bw, bh, color, width) {
  if (pts.length < 2) return;
  const k = Math.cos((pts[0][0] * Math.PI) / 180);
  const xs = pts.map((p) => p[1] * k), ys = pts.map((p) => p[0]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const s = Math.min(bw / Math.max(1e-9, maxX - minX), bh / Math.max(1e-9, maxY - minY));
  const ox = bx + (bw - (maxX - minX) * s) / 2, oy = by + (bh - (maxY - minY) * s) / 2;
  x.save();
  x.strokeStyle = color; x.lineWidth = width; x.lineJoin = 'round'; x.lineCap = 'round';
  x.beginPath();
  xs.forEach((px, i) => { const X = ox + (px - minX) * s, Y = oy + (maxY - ys[i]) * s; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); });
  x.stroke();
  x.restore();
}

// Cover-fit the photo into a box.
function cover(x, img, bx, by, bw, bh) {
  const s = Math.max(bw / img.width, bh / img.height);
  const w = img.width * s, h = img.height * s;
  x.save(); x.beginPath(); x.rect(bx, by, bw, bh); x.clip();
  x.drawImage(img, bx + (bw - w) / 2, by + (bh - h) / 2, w, h);
  x.restore();
}

function fit(x, text, font, size, max) {
  let n = size;
  do { x.font = font(n); n -= 4; } while (x.measureText(text).width > max && n > 20);
}

// c: { race, dist, date, time (s), bib, pts, photo (an Image or null) }. f: font families.
export function finishCard(c, look = 'clean', size = 'story', f = {}) {
  const [W, H] = FINISH_SIZES[size];
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  const body = f.body || 'system-ui, sans-serif', cond = f.condensed || body;
  const F = (w, fam = body) => (n) => `${w} ${n}px ${fam}`;
  const k = exactKm(c.km);
  const pace = c.time && k ? Math.round(c.time / k) : null;
  const line = [c.dist, pace ? `${Math.floor(pace / 60)}:${String(pace % 60).padStart(2, '0')} /km` : null, c.bib ? `Bib ${c.bib}` : null].filter(Boolean).join('  ·  ');
  const T = showTime(c.time);
  const M = 80;

  if (look === 'print') {
    // A print: cream paper, the photo (or the route) in a window, the facts in ink below.
    x.fillStyle = '#f3efe6'; x.fillRect(0, 0, W, H);
    const ph = H - 520;
    if (c.photo) cover(x, c.photo, M, M, W - 2 * M, ph);
    else { x.fillStyle = '#e6e0d3'; x.fillRect(M, M, W - 2 * M, ph); route(x, c.pts, M + 80, M + 80, W - 2 * M - 160, ph - 160, '#1c1a17', 10); }
    x.fillStyle = '#1c1a17'; x.textBaseline = 'alphabetic';
    fit(x, c.race.toUpperCase(), F(700), 40, W - 2 * M - 200); x.fillText(c.race.toUpperCase(), M, M + ph + 80);
    fit(x, T, F(800, cond), 200, W - 2 * M - 220); x.fillText(T, M - 6, M + ph + 260);
    x.fillStyle = '#5f5a52'; x.font = F(500)(34); x.fillText(line, M, M + ph + 330);
    if (c.photo && c.pts.length > 1) route(x, c.pts, W - M - 180, M + ph + 50, 180, 180, '#1c1a17', 6);
    x.font = F(500)(28); if (c.date) x.fillText(c.date, M, H - M + 10);
    x.textAlign = 'right'; x.fillText('runcal.link', W - M, H - M + 10); x.textAlign = 'left';
    return cv;
  }

  const clear = look === 'overlay';
  if (!clear) {
    if (c.photo) cover(x, c.photo, 0, 0, W, H);
    else { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#16161a'); g.addColorStop(1, '#2a1a12'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
  }
  x.fillStyle = '#ffffff';
  if (clear) { x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 18; }

  if (look === 'bold') {
    // The time, huge in the middle, the route faint behind it.
    if (!clear) { x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(0, 0, W, H); }
    route(x, c.pts, M, H * 0.18, W - 2 * M, H * 0.64, 'rgba(255,255,255,.28)', 14);
    x.fillStyle = '#ffffff'; x.textAlign = 'center';
    fit(x, c.race.toUpperCase(), F(700), 44, W - 2 * M); x.fillText(c.race.toUpperCase(), W / 2, H / 2 - 170);
    fit(x, T, F(800, cond), 300, W - 2 * M); x.fillText(T, W / 2, H / 2 + 90);
    x.font = F(500)(40); x.fillText(line, W / 2, H / 2 + 170);
    x.font = F(500)(30); x.globalAlpha = 0.8; x.fillText([c.date, 'runcal.link'].filter(Boolean).join('  ·  '), W / 2, H - 110); x.globalAlpha = 1;
    x.textAlign = 'left';
    return cv;
  }

  // Clean, and the see-through overlay: the facts low on the left, the route high on the right.
  if (!clear) {
    const g = x.createLinearGradient(0, H * 0.5, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)');
    x.fillStyle = g; x.fillRect(0, H * 0.5, W, H * 0.5);
  }
  route(x, c.pts, W - M - 300, size === 'story' ? 180 : M, 300, 300, '#ffffff', 9);
  x.fillStyle = '#ffffff';
  const y = H - (size === 'story' ? 260 : 150);
  fit(x, c.race.toUpperCase(), F(700), 42, W - 2 * M); x.fillText(c.race.toUpperCase(), M, y - 250);
  fit(x, T, F(800, cond), 250, W - 2 * M); x.fillText(T, M - 8, y - 20);
  x.font = F(500)(38); x.fillText(line, M, y + 50);
  x.globalAlpha = 0.8; x.font = F(500)(30); x.fillText([c.date, 'runcal.link'].filter(Boolean).join('  ·  '), M, y + 110); x.globalAlpha = 1;
  return cv;
}
