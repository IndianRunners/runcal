// The Strava Wrap cards (wrap.js) in PuneRunners club colours, a port of the drawer on
// punerunners.com/stravawrap2026. Cream pages with the maroon band; the first and last
// cards are maroon all over, like a finisher's medal ribbon.
import { MONTHS } from './wrap.js';
import { WRAP_SIZES, halftone } from './wrapcard.js';

const CREAM = '#FBF4E6', PAPER = '#FFFBF3', MAROON = '#7A1F2B', SAFFRON = '#F28C28', INK = '#1E1A17', ASH = '#6F6A64', LINE = '#E9E1D2';
const DAY = 86400000, M = 72;

let badge = null;
const loadBadge = () => badge || (badge = new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = '/brand/prc-badge.svg'; }));

export async function wrapCardPRC(card, Y, i, size = 'story', anton = 'Anton') {
  const DISPLAY = `${anton}, Impact, sans-serif`;
  const BODY = `${getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'system-ui'}, system-ui, sans-serif`;
  const [W, H] = WRAP_SIZES[size];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  try { await Promise.all([document.fonts.load(`italic 400 100px ${anton}`), document.fonts.ready]); } catch {}
  const mark = await loadBadge();
  const story = size === 'story', cover = card.id === 'intro' || card.id === 'summary';
  const bg = cover ? MAROON : CREAM, fg = cover ? CREAM : INK, big = cover ? CREAM : MAROON, soft = cover ? '#E8C9B5' : ASH, line = cover ? '#94394A' : LINE;
  const disp = (px) => { x.font = `italic 400 ${Math.round(px)}px ${DISPLAY}`; };
  const body = (px, w = 600) => { x.font = `${w} ${Math.round(px)}px ${BODY}`; };
  const fit = (t, px, set, max, min = 18) => { set(px); while (px > min && x.measureText(t).width > max) set(--px); };
  const inner = W - 2 * M;
  x.textBaseline = 'alphabetic'; x.textAlign = 'left';
  x.fillStyle = bg; x.fillRect(0, 0, W, H);

  // The band: badge, club name, and the card's place in the story.
  const band = story ? 200 : 168;
  x.fillStyle = cover ? '#5E1720' : MAROON; x.fillRect(0, 0, W, band);
  if (mark) x.drawImage(mark, M, (band - 96) / 2, 96, 96);
  x.fillStyle = CREAM; disp(56); x.textBaseline = 'middle'; x.fillText('PUNERUNNERS', M + 122, band / 2 + 2);
  x.textAlign = 'right'; body(28, 600); x.fillStyle = '#E8C9B5'; x.fillText(`${String(i + 1).padStart(2, '0')} / ${String(card.total).padStart(2, '0')}`, W - M, band / 2); x.textAlign = 'left';
  x.textBaseline = 'alphabetic';
  x.fillStyle = SAFFRON; x.fillRect(0, band, W * card.pos, 8);

  if (card.big) { x.fillStyle = cover ? '#94394A' : '#F28C2855'; halftone(x, W - 150, band + (story ? 230 : 170), story ? 150 : 110, story ? 22 : 18); }
  let y = band + (story ? 130 : 96);
  x.fillStyle = SAFFRON; body(34, 700); x.fillText(card.kicker.toUpperCase(), M, y);
  y += story ? 40 : 28;

  if (card.big) {
    const size0 = story ? 330 : 230;
    fit(card.big, size0, disp, inner - (card.unit ? 170 : 0));
    const h = parseInt(x.font.match(/(\d+)px/)[1], 10);
    y += h;
    x.fillStyle = cover ? '#5E1720' : SAFFRON; x.fillText(card.big, M + 2, y + 10);
    x.fillStyle = big; x.fillText(card.big, M - 6, y);
    const bw = x.measureText(card.big).width;
    if (card.unit) { x.fillStyle = SAFFRON; disp(h * 0.38); x.fillText(card.unit.toUpperCase(), M + bw + 22, y); }
    y += story ? 40 : 24;
  }
  if (card.title) { y += story ? 90 : 72; x.fillStyle = card.big ? (cover ? CREAM : INK) : big; fit(card.title.toUpperCase(), card.big ? 64 : 92, disp, inner); x.fillText(card.title.toUpperCase(), M, y); }
  if (card.sub) { y += 56; x.fillStyle = soft; fit(card.sub, 32, (p) => body(p, 400), inner); x.fillText(card.sub, M, y); }
  y += story ? 70 : 48;

  const panel = (top, h) => { if (cover) return; x.fillStyle = PAPER; x.strokeStyle = INK; x.lineWidth = 4; x.beginPath(); x.roundRect(M, top, inner, h, 28); x.fill(); x.stroke(); };

  if (card.grid) {
    const rh = story ? 210 : 150, ph = Math.ceil(card.grid.length / 2) * rh + 40;
    panel(y, ph);
    card.grid.forEach(([v, l], k) => {
      const cx = M + 48 + (k % 2) * (inner / 2), cy = y + 60 + Math.floor(k / 2) * rh;
      x.fillStyle = soft; body(28, 600); x.fillText(l.toUpperCase(), cx, cy);
      x.fillStyle = fg; fit(v, story ? 110 : 84, disp, inner / 2 - 70); x.fillText(v, cx, cy + (story ? 120 : 92));
    });
    y += ph + 30;
  }
  if (card.rows) {
    const rows = card.rows.slice(0, story ? 7 : 5), rh = story ? 150 : 112;
    panel(y, rows.length * rh + 20);
    let ry = y + 24;
    rows.forEach(([l, v, s], k) => {
      if (k) { x.fillStyle = line; x.fillRect(M + 40, ry, inner - 80, 2); }
      x.fillStyle = fg; fit(l, 34, (p) => body(p, 600), inner * 0.5); x.fillText(l, M + 40, ry + 58);
      x.fillStyle = big; x.textAlign = 'right'; fit(v, 64, disp, inner * 0.42); x.fillText(v, W - M - 40, ry + 70); x.textAlign = 'left';
      if (s) { x.fillStyle = soft; fit(s, 26, (p) => body(p, 400), inner * 0.5); x.fillText(s, M + 40, ry + 100); }
      ry += rh;
    });
    y += rows.length * rh + 50;
  }
  if (card.meters) {
    const rh = story ? 190 : 150;
    panel(y, card.meters.length * rh + 30);
    card.meters.forEach(([l, share, s], k) => {
      const my = y + 70 + k * rh;
      x.fillStyle = fg; disp(52); x.fillText(l.toUpperCase(), M + 40, my);
      x.textAlign = 'right'; x.fillStyle = big; x.fillText(`${Math.round(share * 100)}%`, W - M - 40, my); x.textAlign = 'left';
      x.fillStyle = LINE; x.beginPath(); x.roundRect(M + 40, my + 24, inner - 80, 26, 13); x.fill();
      x.fillStyle = k ? SAFFRON : MAROON; x.beginPath(); x.roundRect(M + 40, my + 24, Math.max(26, (inner - 80) * share), 26, 13); x.fill();
      x.fillStyle = soft; fit(s, 28, (p) => body(p, 400), inner - 80); x.fillText(s, M + 40, my + 92);
    });
  }
  if (card.bars) {
    const bh = story ? 640 : 380, gap = 16, w = (inner - 80 - gap * 11) / 12, max = Math.max(...card.bars, 0.001);
    const top = Math.max(y, H - (story ? 220 : 150) - bh - 120);
    panel(top, bh + 120);
    card.bars.forEach((v, k) => {
      const h = v > 0 ? Math.max(10, (v / max) * (bh - 40)) : 6, bx = M + 40 + k * (w + gap);
      x.fillStyle = k === card.best ? MAROON : v > 0 ? SAFFRON : LINE;
      x.beginPath(); x.roundRect(bx, top + 40 + bh - 40 - h, w, h, 8); x.fill();
      x.fillStyle = k === card.best ? MAROON : ASH; body(26, 700); x.textAlign = 'center'; x.fillText(MONTHS[k][0], bx + w / 2, top + bh + 50); x.textAlign = 'left';
    });
  }
  if (card.cal) {
    const vals = [...Y.byDay.values()].map((v) => v.sec).sort((a, b) => a - b);
    const q = (f) => vals[Math.min(vals.length - 1, Math.floor(vals.length * f))];
    const cut = [q(0.25), q(0.5), q(0.75)];
    const shade = (v) => (!v ? LINE : v <= cut[0] ? '#F7C99A' : v <= cut[1] ? SAFFRON : v <= cut[2] ? '#B5452F' : MAROON);
    const cols = story ? 3 : 4, gapX = 28, mw = (inner - 80 - (cols - 1) * gapX) / cols, cell = (mw - 6 * 4) / 7, mh = 44 + cell * 6 + 20 + 4 * 5;
    const rowsN = Math.ceil(12 / cols);
    panel(y, rowsN * (mh + 10) + 50);
    MONTHS.forEach((m, k) => {
      const mx = M + 40 + (k % cols) * (mw + gapX), my = y + 40 + Math.floor(k / cols) * (mh + 10);
      x.fillStyle = INK; body(24, 700); x.fillText(m.toUpperCase(), mx, my + 24);
      const first = Date.UTC(Y.year, k, 1), n = new Date(Date.UTC(Y.year, k + 1, 0)).getUTCDate(), off = (new Date(first).getUTCDay() + 6) % 7;
      for (let d = 0; d < n; d++) {
        const v = Y.byDay.get(first / DAY + d)?.sec, p = off + d; // keys are India-time day numbers
        x.fillStyle = shade(v); x.beginPath(); x.roundRect(mx + (p % 7) * (cell + 4), my + 40 + Math.floor(p / 7) * (cell + 4), cell, cell, 3); x.fill();
      }
    });
  }
  if (card.facts) {
    for (const [v, l] of card.facts) {
      y += story ? 150 : 104;
      x.fillStyle = MAROON; fit(v, story ? 150 : 104, disp, inner); x.fillText(v, M, y);
      x.fillStyle = INK; fit(l, 34, (p) => body(p, 600), inner); x.fillText(l, M, y + 54);
      y += story ? 90 : 70;
    }
  }
  if (card.chips) {
    let cx = M; body(32, 700);
    for (const b of card.chips) {
      const w = x.measureText(b.name.toUpperCase()).width + 56;
      if (cx + w > W - M) { cx = M; y += 92; }
      x.fillStyle = b.got ? MAROON : 'transparent'; x.strokeStyle = b.got ? MAROON : '#CFC6B6'; x.lineWidth = 3;
      x.beginPath(); x.roundRect(cx, y, w, 72, 36); x.fill(); x.stroke();
      x.fillStyle = b.got ? CREAM : ASH; x.fillText(b.name.toUpperCase(), cx + 28, y + 47);
      cx += w + 14;
    }
  }
  if (card.foot) { x.fillStyle = SAFFRON; disp(60); x.fillText(card.foot.toUpperCase(), M, H - (story ? 260 : 190)); }

  x.fillStyle = line; x.fillRect(M, H - (story ? 140 : 100), inner, 3);
  x.fillStyle = soft; body(28, 400);
  x.fillText('runcal.link/stravawrap2026', M, H - (story ? 84 : 52));
  x.textAlign = 'right'; x.fillText('Run data from Strava', W - M, H - (story ? 84 : 52)); x.textAlign = 'left';
  return await (await fetch(c.toDataURL('image/png'))).blob();
}
