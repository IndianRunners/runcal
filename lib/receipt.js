// A race as a shop receipt: black on white, as wide as an 80 mm roll prints, as long as it needs to be.
import { route } from './finishcard.js';
import { exactKm, showTime } from './time.js';
import { qr } from './qr.js';

const W = 576, PAD = 28, X2 = 2; // 576 dots is what an 80 mm receipt printer lays across; drawn twice as fine for paper and phones
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, "Roboto Mono", "Courier New", monospace';
const paceOf = (t, k) => { const p = Math.round(t / k); return `${Math.floor(p / 60)}:${String(p % 60).padStart(2, '0')} /km`; };

// c: { race, city, dist, km, date, time, bib, pts, name, gun, splits, ranks, by, synced, url }. Lines left out when unknown.
export function receiptLines(c) {
  const k = exactKm(c.km), r = c.ranks || {};
  return [
    [c.name && ['Runner', c.name], c.bib && ['Bib', c.bib], ['Distance', c.km ? `${c.km} km` : c.dist]],
    (c.splits || []).map((s) => [`${s.km} km`, showTime(s.time)]),
    [c.gun && ['Gun time', showTime(c.gun)], k && ['Pace', paceOf(c.time, k)]],
    [r.overall && ['Overall place', r.overall], r.gender && ['Gender place', r.gender], r.category && ['Category place', r.category]],
  ].map((g) => g.filter((l) => l && l[1])).filter((g) => g.length);
}

export function receiptCard(c) {
  const cv = document.createElement('canvas'), x = cv.getContext('2d');
  const wrap = (t, font, w) => { x.font = font; return t.split(' ').reduce((a, word) => { const l = a.at(-1); if (l && x.measureText(`${l} ${word}`).width > w) a.push(word); else a[a.length - 1] = l ? `${l} ${word}` : word; return a; }, ['']); };
  const inner = W - PAD * 2, todo = [];
  let y = 40;
  const put = (draw, h) => { const at = y; todo.push(() => draw(at)); y += h; };
  const mid = (t, size, weight = 400) => { const font = `${weight} ${size}px ${MONO}`; for (const l of wrap(t, font, inner)) put((at) => { x.font = font; x.textAlign = 'center'; x.fillText(l, W / 2, at + size, inner); }, size * 1.3); };
  const rule = () => { y += 12; put((at) => { x.setLineDash([8, 6]); x.lineWidth = 2; x.beginPath(); x.moveTo(PAD, at); x.lineTo(W - PAD, at); x.stroke(); x.setLineDash([]); }, 14); };
  const row = ([a, b], size = 24, weight = 400) => put((at) => {
    x.font = `${weight} ${size}px ${MONO}`; x.textAlign = 'left'; x.fillText(a, PAD, at + size);
    x.textAlign = 'right'; x.fillText(String(b), W - PAD, at + size, inner - x.measureText(`${a} `).width);
  }, size * 1.45);

  mid(c.race.toUpperCase(), 34, 700);
  if (c.city || c.date) mid([c.city, c.date].filter(Boolean).join(', '), 22);
  for (const g of receiptLines(c)) { rule(); g.forEach((l) => row(l)); }
  rule();
  row([c.synced ? 'MOVING TIME' : 'TIME', showTime(c.time)], c.synced ? 34 : 44, 700);
  rule();
  if (c.pts.length > 1) { y += 10; put((at) => route(x, c.pts, W / 2, at + 150, 290, '#000', 5), 320); rule(); }
  mid(c.synced ? `From ${c.synced}, not an official result` : c.by ? `Timed by ${c.by}` : 'Time as the runner entered it', 20);
  const code = qr(c.url), dot = Math.floor(150 / code.length), side = dot * code.length;
  y += 16;
  put((at) => code.forEach((line, j) => line.forEach((on, i) => { if (on) x.fillRect((W - side) / 2 + i * dot, at + j * dot, dot, dot); })), side + 10);
  mid('runcal.link', 20);
  mid('Thank you. Run again.', 22, 700);

  cv.width = W * X2; cv.height = Math.ceil(y + 34) * X2;
  x.scale(X2, X2);
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, cv.height);
  x.fillStyle = '#000'; x.strokeStyle = '#000';
  todo.forEach((draw) => draw());
  return cv;
}
