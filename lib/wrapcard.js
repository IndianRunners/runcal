// The Strava Wrap cards (lib/wrap.js), drawn on a canvas in RunCal's black card
// style. Nothing is uploaded: the picture is made here and saved or shared from here.
import { MONTHS } from './wrap.js';

export const WRAP_SIZES = { story: [1080, 1920], square: [1080, 1080] };
// One accent per card, so a swipe through feels alive; all readable on black.
const TINTS = ['#ff6b3d', '#c6ff3d', '#ff5fa2', '#7c8cff', '#3dd6c6', '#ffc83d'];
const DAY = 86400000;
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
// The same layout in three looks: RunCal black, bold colour blocks, and a till receipt.
const THEMES = {
  runcal: (t) => ({ bg: '#000', ink: '#ffffff', soft: '#a1a1aa', muted: '#5b5b63', dim: '#1c1c1f', mid: '#3a3a40', acc: t, onAcc: '#000', shadow: t, halftone: `${t}66` }),
  bold: (t) => ({ bg: t, ink: '#000000', soft: '#000000bb', muted: '#00000088', dim: '#00000022', mid: '#00000055', acc: '#000000', onAcc: t }),
  // Two-ink print: blue over cream with a pink misregistration and a halftone sun.
  riso: () => ({ bg: '#f2ebdd', ink: '#1d1b2e', soft: '#3b3950', muted: '#7a7589', dim: '#ddd3bf', mid: '#a7a0b6', acc: '#0a6fb8', onAcc: '#f2ebdd', shadow: '#ee4fa3', sun: '#ffd31a', halftone: '#ee4fa3' }),
  receipt: () => ({ bg: '#f4f1ea', ink: '#111111', soft: '#3d3d3d', muted: '#77746d', dim: '#d9d4c7', mid: '#9c978b', acc: '#111111', onAcc: '#f4f1ea', font: MONO }),
};

// A circle of dots, like a halftone screen; an optional solid disc in the middle.
export function halftone(x, cx, cy, r, step, sun) {
  for (let dx = -r; dx <= r; dx += step) for (let dy = -r; dy <= r; dy += step) {
    if (dx * dx + dy * dy > r * r) continue;
    x.beginPath(); x.arc(cx + dx, cy + dy, step * 0.22, 0, 7); x.fill();
  }
  if (sun) { x.fillStyle = sun; x.globalAlpha = 0.9; x.beginPath(); x.arc(cx, cy, r * 0.58, 0, 7); x.fill(); x.globalAlpha = 1; }
}

export async function wrapCard(card, Y, i, size = 'story', look = 'runcal', condensed = '') {
  const [W, H] = WRAP_SIZES[size];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const tint = TINTS[i % TINTS.length], T = THEMES[look](tint);
  const { ink: INK, soft: SOFT, muted: MUTED, dim: DIM } = T;
  const fam = (look === 'riso' && condensed ? `${condensed}, ` : '') + (T.font || `${css.getPropertyValue('--font-display').trim() || '"Bricolage Grotesque"'}, ${css.getPropertyValue('--font-sans').trim() || 'system-ui'}, system-ui, sans-serif`);
  const font = (px, w = 700) => { x.font = `${w} ${Math.round(px)}px ${fam}`; };
  const fit = (t, px, w, max, min = 18) => { font(px, w); while (px > min && x.measureText(t).width > max) font(--px, w); };
  try { await Promise.all([document.fonts.ready, condensed && document.fonts.load(`800 100px ${condensed}`)]); } catch {}
  const story = size === 'story', pad = 88, inner = W - pad * 2;
  x.fillStyle = T.bg; x.fillRect(0, 0, W, H);
  if (look === 'receipt') { // torn paper edges
    x.fillStyle = '#d9d4c7';
    for (let k = 0; k < W; k += 36) for (const e of [0, H]) { x.beginPath(); x.moveTo(k, e); x.lineTo(k + 18, e ? e - 18 : 18); x.lineTo(k + 36, e); x.fill(); }
  }
  if (T.halftone && card.big) { x.fillStyle = T.halftone; halftone(x, W - 150, story ? 330 : 230, story ? 170 : 120, story ? 22 : 18, T.sun); }
  x.textBaseline = 'top';
  // A thin progress line, like a story.
  x.fillStyle = DIM; x.fillRect(pad, story ? 120 : 56, inner, 4);
  x.fillStyle = T.acc; x.fillRect(pad, story ? 120 : 56, inner * card.pos, 4);

  let y = story ? 220 : 110;
  x.fillStyle = T.acc; x.beginPath(); x.arc(pad + 8, y + 16, 8, 0, 7); x.fill();
  x.fillStyle = SOFT; fit(card.kicker.toUpperCase(), 32, 700, inner - 34); x.fillText(card.kicker.toUpperCase(), pad + 32, y);
  y += story ? 90 : 64;

  if (card.big) {
    fit(card.big, story ? 300 : 210, 800, inner - (card.unit ? 140 : 0));
    if (T.shadow) { x.fillStyle = T.shadow; x.fillText(card.big, pad + 4, y + 10); }
    x.fillStyle = look === 'riso' ? T.acc : INK; x.fillText(card.big, pad - 6, y);
    const bw = x.measureText(card.big).width;
    if (card.unit) { x.fillStyle = T.acc; font(56, 700); x.fillText(card.unit, pad + bw + 12, y + (story ? 210 : 140)); }
    y += story ? 320 : 220;
  }
  if (card.title) { const t = look === 'riso' ? card.title.toUpperCase() : card.title; x.fillStyle = card.big ? T.acc : INK; fit(t, card.big ? 56 : 76, 800, inner); x.fillText(t, pad, y); y += card.big ? 80 : 104; }
  if (card.sub) { x.fillStyle = SOFT; fit(card.sub, 34, 500, inner); x.fillText(card.sub, pad, y); y += 70; }
  y += 20;

  if (card.grid) {
    const cw = inner / 2, rh = story ? 190 : 140;
    x.fillStyle = DIM; x.fillRect(pad, y, inner, 2); y += 40;
    card.grid.forEach(([v, l], k) => {
      const cx = pad + (k % 2) * cw, cy = y + Math.floor(k / 2) * rh;
      x.fillStyle = INK; fit(v, story ? 84 : 64, 800, cw - 30); x.fillText(v, cx, cy);
      x.fillStyle = MUTED; font(30, 500); x.fillText(l, cx, cy + (story ? 100 : 76));
    });
    y += Math.ceil(card.grid.length / 2) * rh;
  }
  if (card.rows) {
    const rh = story ? 150 : 104;
    for (const [l, v, s] of card.rows.slice(0, story ? 7 : 5)) {
      x.fillStyle = DIM; x.fillRect(pad, y, inner, 2);
      x.fillStyle = SOFT; fit(l, 34, 600, inner * 0.55); x.fillText(l, pad, y + 26);
      x.fillStyle = INK; x.textAlign = 'right'; fit(v, 46, 800, inner * 0.45); x.fillText(v, W - pad, y + 22); x.textAlign = 'left';
      if (s) { x.fillStyle = MUTED; fit(s, 26, 500, inner); x.fillText(s, pad, y + (story ? 84 : 72)); }
      y += s ? rh : rh - 30;
    }
  }
  if (card.meters) {
    for (const [l, share, s] of card.meters) {
      x.fillStyle = INK; font(40, 700); x.fillText(l, pad, y);
      x.textAlign = 'right'; x.fillText(`${Math.round(share * 100)}%`, W - pad, y); x.textAlign = 'left';
      x.fillStyle = DIM; x.beginPath(); x.roundRect(pad, y + 60, inner, 22, 11); x.fill();
      x.fillStyle = T.acc; x.beginPath(); x.roundRect(pad, y + 60, Math.max(22, inner * share), 22, 11); x.fill();
      x.fillStyle = MUTED; fit(s, 28, 500, inner); x.fillText(s, pad, y + 98);
      y += story ? 190 : 150;
    }
  }
  if (card.bars) {
    const bh = story ? 560 : 330, gap = 18, w = (inner - gap * 11) / 12, max = Math.max(...card.bars, 0.001);
    y = Math.max(y, H - (story ? 260 : 150) - bh);
    card.bars.forEach((v, k) => {
      const h = v > 0 ? Math.max(10, (v / max) * bh) : 6;
      x.fillStyle = k === card.best ? T.acc : v > 0 ? T.mid : DIM;
      x.beginPath(); x.roundRect(pad + k * (w + gap), y + bh - h, w, h, Math.min(w / 2, 12)); x.fill();
      x.fillStyle = k === card.best ? INK : MUTED; font(28, 700); x.textAlign = 'center';
      x.fillText(MONTHS[k][0], pad + k * (w + gap) + w / 2, y + bh + 16); x.textAlign = 'left';
    });
  }
  if (card.cal) {
    // Twelve months, each a little grid of days, brighter for longer days.
    const vals = [...Y.byDay.values()].map((v) => v.sec).sort((a, b) => a - b);
    const q = (f) => vals[Math.min(vals.length - 1, Math.floor(vals.length * f))];
    const cut = [q(0.25), q(0.5), q(0.75)];
    const shade = (v) => (!v ? DIM : v <= cut[0] ? `${T.acc}55` : v <= cut[1] ? `${T.acc}88` : v <= cut[2] ? `${T.acc}bb` : T.acc);
    const cols = story ? 3 : 4, mw = (inner - (cols - 1) * 36) / cols, cell = (mw - 6 * 5) / 7, mh = cell * 6 + 25 + 56;
    MONTHS.forEach((m, k) => {
      const mx = pad + (k % cols) * (mw + 36), my = y + Math.floor(k / cols) * (mh + (story ? 30 : 6));
      x.fillStyle = SOFT; font(26, 700); x.fillText(m, mx, my);
      const first = Date.UTC(Y.year, k, 1), n = new Date(Date.UTC(Y.year, k + 1, 0)).getUTCDate(), off = (new Date(first).getUTCDay() + 6) % 7;
      for (let d = 0; d < n; d++) {
        const v = Y.byDay.get(first / DAY + d)?.sec; // the keys are India-time day numbers
        const p = off + d;
        x.fillStyle = shade(v); x.beginPath(); x.roundRect(mx + (p % 7) * (cell + 5), my + 44 + Math.floor(p / 7) * (cell + 5), cell, cell, 4); x.fill();
      }
    });
  }
  if (card.facts) {
    for (const [v, l] of card.facts) {
      x.fillStyle = T.acc; fit(v, story ? 120 : 84, 800, inner); x.fillText(v, pad, y);
      x.fillStyle = SOFT; fit(l, 34, 500, inner); x.fillText(l, pad, y + (story ? 136 : 96));
      y += story ? 250 : 170;
    }
  }
  if (card.chips) {
    let cx = pad;
    font(34, 700);
    for (const b of card.chips) {
      const w = x.measureText(b.name).width + 56;
      if (cx + w > W - pad) { cx = pad; y += 92; }
      x.fillStyle = b.got ? T.acc : DIM; x.beginPath(); x.roundRect(cx, y, w, 72, 36); x.fill();
      x.fillStyle = b.got ? T.onAcc : MUTED; x.fillText(b.name, cx + 28, y + 18);
      cx += w + 16;
    }
  }
  if (card.foot) { x.fillStyle = SOFT; font(40, 600); x.fillText(card.foot, pad, H - (story ? 300 : 170)); }

  x.fillStyle = MUTED; font(26, 500);
  x.fillText('runcal.link/stravawrap2026', pad, H - (story ? 110 : 70));
  x.textAlign = 'right'; x.fillText('Powered by PunRunners', W - pad, H - (story ? 110 : 70)); x.textAlign = 'left';
  return await (await fetch(c.toDataURL('image/png'))).blob();
}
