// A finisher's medal: what is engraved on it, as height maps (white stands up, black is sunk), and the flat parts of its picture.
import { exactKm, showTime } from './time.js';
import { FINISH_SIZES, cover, fitSize, route, text } from './finishcard.js';

export const METALS = { gold: ['#ffd27a', '#8f5f1a'], silver: ['#ffffff', '#6b717b'], black: ['#ffd27a', '#17181c'] };
const N = 1024, MID = N / 2;

// Words round the edge, each letter turned to stand on the ring; under: read along the bottom.
function ring(x, words, font, r, under = false) {
  const max = 2.6; // radians: more would run into the words on the other half
  let n = 58;
  for (; n > 20; n -= 2) { x.font = font(n); if ((x.measureText(words).width + words.length * n * 0.12) / r <= max) break; }
  x.save();
  x.translate(MID, MID); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
  const wide = [...words].map((ch) => x.measureText(ch).width + n * 0.12), way = under ? -1 : 1;
  let a = -way * wide.reduce((s, w) => s + w, 0) / r / 2;
  [...words].forEach((ch, i) => {
    a += (way * wide[i]) / r / 2;
    x.save(); x.rotate(a); x.fillText(ch, 0, under ? r : -r); x.restore();
    a += (way * wide[i]) / r / 2;
  });
  x.restore();
}

// c is the finish card's own c, plus name. Only what is known is engraved.
export function medalFace(c, f, back = false) {
  const cv = document.createElement('canvas');
  cv.width = N; cv.height = N;
  const x = cv.getContext('2d'), wide = (w) => (n) => `${w} ${n}px ${f.wide}`, inner = 366;
  x.fillStyle = '#000'; x.fillRect(0, 0, N, N);
  // Short rays inside the ring, clear of the words.
  x.strokeStyle = '#8a8a8a'; x.lineWidth = 4;
  for (let i = 0; i < 120; i++) { const a = (i * Math.PI) / 60, from = i % 2 ? 346 : 334; x.beginPath(); x.moveTo(MID + Math.cos(a) * from, MID + Math.sin(a) * from); x.lineTo(MID + Math.cos(a) * inner, MID + Math.sin(a) * inner); x.stroke(); }
  x.strokeStyle = '#fff'; x.lineWidth = 7;
  x.beginPath(); x.arc(MID, MID, inner, 0, 7); x.stroke();
  for (const a of [0, Math.PI]) { x.beginPath(); x.fillStyle = '#fff'; x.arc(MID + Math.cos(a) * 432, MID, 9, 0, 7); x.fill(); }

  const put = (t, y, max, w = 800, room = 590) => { x.fillStyle = '#fff'; text(x, t, MID, y, wide(w)(fitSize(x, t, wide(w), max, room))); };
  const dist = c.km ? `${c.km} KM` : c.dist.toUpperCase(), k = exactKm(c.km), pace = c.time && k ? showTime(Math.round(c.time / k)) : null;
  if (back) {
    ring(x, 'FINISHER', wide(800), 432);
    ring(x, 'RUNCAL.LINK', wide(700), 432, true);
    if (c.name) put(c.name.toUpperCase(), 360, 48, 700, 480);
    put(c.time ? showTime(c.time) : dist, 556, 170);
    const rows = [[c.time && dist, pace && `${pace} /KM`].filter(Boolean).join('  ·  '), c.date.toUpperCase(), c.bib && `BIB ${c.bib}`].filter(Boolean);
    rows.forEach((t, i) => put(t, 640 + i * 66, 44, 700, 560 - i * 90));
    return cv;
  }
  ring(x, c.race.toUpperCase(), wide(800), 432);
  const place = [c.city, c.date.slice(-4)].filter(Boolean).join(' ').toUpperCase();
  if (place) ring(x, place, wide(700), 432, true);
  if (c.pts.length > 1) {
    route(x, c.pts, MID, 462, 380, '#fff', 20);
    put(dist, 772, 78, 800, 380);
  } else if (c.km) { put(String(c.km), 580, 250); put('KM', 700, 84); } else put(dist, 560, 200);
  return cv;
}

// Its front as a small flat picture, for the row of looks.
export function medalThumb(c, f) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d'), s = 240;
  cv.width = s; cv.height = s;
  const g = x.createLinearGradient(0, 0, s, s);
  g.addColorStop(0, '#ffe7ae'); g.addColorStop(0.5, '#c98f2e'); g.addColorStop(1, '#ffd98a');
  x.beginPath(); x.arc(s / 2, s / 2, s / 2, 0, 7); x.fillStyle = g; x.fill(); x.clip();
  x.globalCompositeOperation = 'screen'; x.globalAlpha = 0.75;
  x.drawImage(medalFace(c, f), 8, 8, s - 16, s - 16);
  return cv;
}

// What lies behind the medal and the words under it.
export function medalBack(x, c, size, clear, f) {
  const [W, H] = FINISH_SIZES[size], low = H - (size === 'story' ? 250 : 110);
  x.clearRect(0, 0, W, H);
  if (!clear) {
    if (c.photo) cover(x, c.photo, W, H);
    else {
      const g = x.createRadialGradient(W / 2, H * 0.5, 80, W / 2, H * 0.5, H * 0.62);
      g.addColorStop(0, '#3a4640'); g.addColorStop(1, '#0c0f0e');
      x.fillStyle = g; x.fillRect(0, 0, W, H);
    }
    const g = x.createLinearGradient(0, H * 0.6, 0, H);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.55)');
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  x.fillStyle = '#fff';
  const t = c.time ? showTime(c.time) : '', font = (n) => `800 ${n}px ${f.wide}`;
  if (t) text(x, t, W / 2, low, font(fitSize(x, t, font, 104, W - 200)), { track: -2 });
  text(x, 'runcal.link', W / 2, H - 50, `500 24px ${f.body}`, { track: 2, alpha: 0.7 });
}
