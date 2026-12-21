// The Strava Wrap cards (lib/wrap.js), drawn on a canvas: one layout in five looks.
// Every card fills its frame, so it reads on a phone held at arm's length.
// Nothing is uploaded: the picture is made here and saved or shared from here.
import { MONTHS } from './wrap.js';

export const WRAP_SIZES = { story: [1080, 1920], square: [1080, 1080] };
// One accent per card, so a swipe through feels alive; all readable on black.
const TINTS = ['#ff6b3d', '#c6ff3d', '#ff5fa2', '#7c8cff', '#3dd6c6', '#ffc83d'];
const DAY = 86400000;
const MONO = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace';
const MAROON = '#7A1F2B', SAFFRON = '#F28C28', CREAM = '#FBF4E6';

// t: the card's accent. cover: the first and last cards. f: font families from the page.
const THEMES = {
  runcal: (t, cover, f) => ({ stretch: 'condensed', bg: '#000000', ink: '#ffffff', soft: '#b4b4bd', muted: '#85858f', dim: '#222226', mid: '#3a3a40', acc: t, onAcc: '#000000', shadow: t, halftone: `${t}55`, glow: t, panel: '#111114' }),
  // PuneRunners club colours: cream pages under a maroon band, maroon covers.
  prc: (t, cover, f) => ({
    ...(cover
      ? { bg: MAROON, ink: CREAM, soft: '#E8C9B5', muted: '#D4A99B', dim: '#94394A', mid: '#B4606F', acc: SAFFRON, onAcc: MAROON, big: CREAM, shadow: '#5E1720', halftone: '#94394A', panel: '#6B1924', band: '#5E1720' }
      : { bg: CREAM, ink: '#1E1A17', soft: '#5f5a54', muted: '#8a847c', dim: '#E3D9C6', mid: SAFFRON, acc: MAROON, onAcc: CREAM, big: MAROON, shadow: SAFFRON, halftone: '#F28C2866', panel: '#FFFBF3', stroke: '#1E1A17', band: MAROON }),
    unit: SAFFRON, kick: SAFFRON, display: f.anton, dw: 400, italic: true, upper: true, dtrack: 0,
  }),
  // Two-ink print: blue over cream with a pink misregistration and a halftone sun.
  riso: (t, cover, f) => ({ bg: '#f2ebdd', ink: '#1d1b2e', soft: '#3b3950', muted: '#6f6a80', dim: '#d9cfba', mid: '#a7a0b6', acc: '#0a6fb8', onAcc: '#f2ebdd', big: '#0a6fb8', unit: '#ee4fa3', shadow: '#ee4fa3', sun: '#ffd31a', halftone: '#ee4fa3', stroke: '#1d1b2e', font: f.condensed, display: f.condensed, upper: true, dtrack: 0 }),
  bold: (t, cover, f) => ({ display: f.shoulders, dw: 900, upper: true, dtrack: 0, bg: t, ink: '#000000', soft: '#000000cc', muted: '#00000099', dim: '#00000026', mid: '#00000055', acc: '#000000', onAcc: t, panel: '#00000014', rings: true }),
  receipt: (t, cover, f) => ({ bg: '#f4f1ea', ink: '#111111', soft: '#3d3d3d', muted: '#6f6c65', dim: '#cfc9bb', mid: '#9c978b', acc: '#111111', onAcc: '#f4f1ea', stroke: '#111111', dash: true, font: f.mono || MONO, display: f.mono || MONO, dtrack: -0.04 }),
};

// A circle of dots, like a halftone screen; an optional solid disc in the middle.
function halftone(x, cx, cy, r, step, sun) {
  for (let dx = -r; dx <= r; dx += step) for (let dy = -r; dy <= r; dy += step) {
    if (dx * dx + dy * dy > r * r) continue;
    x.beginPath(); x.arc(cx + dx, cy + dy, step * 0.22, 0, 7); x.fill();
  }
  if (sun) { x.fillStyle = sun; x.globalAlpha = 0.9; x.beginPath(); x.arc(cx, cy, r * 0.58, 0, 7); x.fill(); x.globalAlpha = 1; }
}

let badge = null;
const loadBadge = () => badge || (badge = new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = '/brand/prc-badge.svg'; }));

export async function wrapCard(card, Y, i, size = 'story', look = 'runcal', fonts = {}) {
  const [W, H] = WRAP_SIZES[size];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const sans = `${css.getPropertyValue('--font-sans').trim() || 'system-ui'}, system-ui, sans-serif`;
  const T = THEMES[look](TINTS[i % TINTS.length], card.id === 'intro' || card.id === 'summary', fonts);
  // Two voices on every card: a display face for numbers and titles, a plain one for the small print.
  const quiet = `${T.font ? `${T.font}, ` : ''}${sans}`;
  const loud = `${T.display || css.getPropertyValue('--font-display').trim() || '"Bricolage Grotesque"'}, ${quiet}`;
  // disp 'hero' is the one big number: where the face has a narrow cut, it stands taller in the same width.
  const face = (px, w, disp) => `${disp && T.italic ? 'italic ' : ''}${disp ? T.dw || w : w} ${disp === 'hero' && T.stretch ? `${T.stretch} ` : ''}${Math.round(px)}px ${disp ? loud : quiet}`;
  // track: letter-spacing in em. Big type sits tighter, small capitals a little open; browsers without it just skip it.
  const font = (px, w = 700, disp = false, track = disp === 'hero' && T.stretch ? 0 : disp ? T.dtrack ?? -0.02 : 0) => { x.font = face(px, w, disp); if ('letterSpacing' in x) x.letterSpacing = `${(px * track).toFixed(1)}px`; };
  const fit = (t, px, w, max, disp = false, track) => { font(px, w, disp, track); while (px > 18 && x.measureText(t).width > max) font(--px, w, disp, track); return px; };
  const up = (t) => (T.upper ? String(t).toUpperCase() : String(t));
  try { await Promise.all([document.fonts.ready, document.fonts.load(face(100, 800, true)), document.fonts.load(face(40, 500, false))]); } catch {}
  const mark = T.band ? await loadBadge() : null;

  const story = size === 'story', pad = 88, inner = W - pad * 2;
  const band = T.band ? (story ? 200 : 120) : 0;
  const top = band ? band + (story ? 110 : 50) : (story ? 220 : 110);
  const bottom = H - (story ? (card.foot ? 380 : 230) : (card.foot ? 220 : 124));
  const blocks = card.grid || card.rows || card.meters || card.bars || card.cal || card.facts || card.chips;
  x.textBaseline = 'top';

  const hero = (y) => {
    const k = card.kicker.toUpperCase();
    x.fillStyle = T.kick || T.acc; x.beginPath(); x.arc(pad + 8, y + 17, 8, 0, 7); x.fill();
    x.fillStyle = T.kick || T.soft; fit(k, 30, 700, inner - 34, false, 0.08); x.fillText(k, pad + 32, y + 1);
    y += story ? 90 : 64;
    if (card.big) {
      const tall = T.stretch ? 1.3 : 1;
      const bp = fit(card.big, (story ? (blocks ? 300 : 440) : (blocks ? 210 : 300)) * tall, 800, inner - (card.unit ? 150 : 0), 'hero');
      if (T.shadow) { x.fillStyle = T.shadow; x.fillText(card.big, pad + 4, y + Math.max(8, bp * 0.035)); }
      x.fillStyle = T.big || T.ink; x.fillText(card.big, pad - 6, y);
      const bw = x.measureText(card.big).width;
      if (card.unit) { x.fillStyle = T.unit || T.acc; font(Math.min(bp * 0.19, 64), 700, true); x.fillText(up(card.unit), pad + bw + 14, y + bp * 0.9 - Math.min(bp * 0.19, 64) * 1.05); }
      y += bp * 1.07;
    }
    if (card.title) { const t = up(card.title), tp = fit(t, card.big ? (blocks ? 56 : 88) : 76, 800, inner, true); x.fillStyle = card.big ? T.acc : T.ink; x.fillText(t, pad, y); y += tp * 1.4; }
    if (card.sub) { x.fillStyle = T.soft; fit(card.sub, 34, 500, inner); x.fillText(card.sub, pad, y); y += 70; }
    return y + 20;
  };

  // The body takes the room it is given: rows grow, and their type with them.
  const body = (y, avail) => {
    const room = (units, min, max) => Math.max(min, Math.min(max, avail / units));
    const panel = (px, py, w, h, r = 28, fill = T.panel) => {
      x.beginPath(); x.roundRect(px, py, w, h, r);
      if (fill) { x.fillStyle = fill; x.fill(); }
      if (T.stroke) { x.strokeStyle = T.stroke; x.lineWidth = T.dash ? 3 : 4; x.setLineDash(T.dash ? [12, 10] : []); x.stroke(); x.setLineDash([]); }
    };
    if (card.grid) {
      const rows = Math.ceil(card.grid.length / 2), gap = 20, cw = (inner - gap) / 2, base = story ? 190 : 140;
      const rh = room(rows, base, 340), k = rh / base, ch = rh - gap;
      const vp = Math.min(...card.grid.map(([v]) => fit(up(v), (story ? 84 : 64) * k, 800, cw - 72, true)));
      const lp = Math.min(40, 30 * k), ty = (ch - vp * 1.12 - lp) / 2;
      card.grid.forEach(([v, l], n) => {
        const cx = pad + (n % 2) * (cw + gap), cy = y + Math.floor(n / 2) * rh;
        panel(cx, cy, cw, ch);
        x.fillStyle = T.ink; font(vp, 800, true); x.fillText(up(v), cx + 36, cy + ty);
        x.fillStyle = T.muted; fit(l, lp, 500, cw - 72); x.fillText(l, cx + 36, cy + ty + vp * 1.12);
      });
      y += rows * rh - gap;
    }
    if (card.rows) {
      const base = story ? 150 : 104, unit = (r) => (r[2] ? 1 : 0.8), units = (rs) => rs.reduce((s, r) => s + unit(r), 0);
      let rows = card.rows.slice(0, 12);
      while (rows.length > 1 && units(rows) * base > avail) rows = rows.slice(0, -1);
      const rh = room(units(rows), base, 250), k = rh / base;
      for (const r of rows) {
        const [l, v, s] = r, h = rh * unit(r), lp = Math.min(34 * k, 48), vp = Math.min(46 * k, 78);
        x.fillStyle = T.dim; x.fillRect(pad, y, inner, 2);
        // A row with no small print centres its one line.
        const ly = s ? y + 26 * k : y + (h - vp) / 2;
        x.fillStyle = T.soft; fit(l, lp, 600, inner * 0.55); x.fillText(l, pad, ly + (vp - lp) / 2);
        x.fillStyle = T.ink; x.textAlign = 'right'; fit(up(v), vp, 800, inner * 0.42, true); x.fillText(up(v), W - pad, ly); x.textAlign = 'left';
        if (s) { x.fillStyle = T.muted; fit(s, Math.min(26 * k, 36), 500, inner); x.fillText(s, pad, y + (story ? 84 : 72) * k); }
        y += h;
      }
    }
    if (card.meters) {
      const base = story ? 190 : 150, rh = room(card.meters.length, base, 300), k = rh / base;
      for (const [l, share, s] of card.meters) {
        const lp = Math.min(40 * k, 62), bh = Math.min(22 * k, 36), by = y + lp * 1.5;
        x.fillStyle = T.ink; font(lp, 700, true); x.fillText(up(l), pad, y);
        x.textAlign = 'right'; x.fillText(`${Math.round(share * 100)}%`, W - pad, y); x.textAlign = 'left';
        x.fillStyle = T.dim; x.beginPath(); x.roundRect(pad, by, inner, bh, bh / 2); x.fill();
        x.fillStyle = T.acc; x.beginPath(); x.roundRect(pad, by, Math.max(bh, inner * share), bh, bh / 2); x.fill();
        x.fillStyle = T.muted; fit(s, Math.min(28 * k, 38), 500, inner); x.fillText(s, pad, by + bh + 16 * k);
        y += rh;
      }
    }
    if (card.bars) {
      const n = card.bars.length, gap = n > 12 ? 7 : 18, w = (inner - gap * (n - 1)) / n, max = Math.max(...card.bars, 0.001), lift = card.show ? 46 : 0, bh = Math.max(200, Math.min(story ? 900 : 330, avail - 60 - lift));
      y += lift;
      card.bars.forEach((v, k) => {
        const h = v > 0 ? Math.max(10, (v / max) * bh) : 6;
        x.fillStyle = k === card.best ? T.acc : v > 0 ? T.mid : T.dim;
        x.beginPath(); x.roundRect(pad + k * (w + gap), y + bh - h, w, h, Math.min(w / 2, 12)); x.fill();
        x.fillStyle = k === card.best ? T.ink : T.muted; font(28, 700); x.textAlign = 'center';
        x.fillText(card.labels ? card.labels[k] : MONTHS[k][0], pad + k * (w + gap) + w / 2, y + bh + 16);
        if (card.show?.[k]) { fit(card.show[k], 32, 700, w + gap - 6); x.fillText(card.show[k], pad + k * (w + gap) + w / 2, y + bh - h - 42); }
        x.textAlign = 'left';
      });
      y += bh + 50;
    }
    if (card.cal) {
      // Twelve months, each a little grid of days, brighter for longer days.
      const vals = [...Y.byDay.values()].map((v) => v.sec).sort((a, b) => a - b);
      const q = (f) => vals[Math.min(vals.length - 1, Math.floor(vals.length * f))];
      const cut = [q(0.25), q(0.5), q(0.75)];
      const shade = (v) => (!v ? T.dim : v <= cut[0] ? `${T.acc}55` : v <= cut[1] ? `${T.acc}88` : v <= cut[2] ? `${T.acc}bb` : T.acc);
      const cols = story ? 3 : 4, R = 12 / cols, gx = 36, gy = story ? 30 : 10, mw = (inner - (cols - 1) * gx) / cols;
      const cell = Math.min((mw - 30) / 7, ((avail - (R - 1) * gy) / R - 69) / 6), mh = cell * 6 + 69;
      MONTHS.forEach((m, k) => {
        const mx = pad + (k % cols) * (mw + gx), my = y + Math.floor(k / cols) * (mh + gy);
        x.fillStyle = T.soft; font(26, 700); x.fillText(up(m), mx, my);
        const first = Date.UTC(Y.year, k, 1), n = new Date(Date.UTC(Y.year, k + 1, 0)).getUTCDate(), off = (new Date(first).getUTCDay() + 6) % 7;
        for (let d = 0; d < n; d++) {
          const v = Y.byDay.get(first / DAY + d)?.sec; // the keys are India-time day numbers
          const p = off + d;
          x.fillStyle = shade(v); x.beginPath(); x.roundRect(mx + (p % 7) * (cell + 5), my + 44 + Math.floor(p / 7) * (cell + 5), cell, cell, 4); x.fill();
        }
      });
      y += R * (mh + gy) - gy;
    }
    if (card.facts) {
      const base = story ? 250 : 170, rh = room(card.facts.length, base, 360), k = rh / base;
      for (const [v, l] of card.facts) {
        x.fillStyle = T.big || T.acc; const vp = fit(up(v), (story ? 120 : 84) * k, 800, inner, true); x.fillText(up(v), pad, y);
        x.fillStyle = T.soft; fit(l, Math.min(34 * k, 46), 500, inner); x.fillText(l, pad, y + vp * 1.13);
        y += rh;
      }
    }
    if (card.chips) {
      // Two columns of badges: earned ones filled, the rest left as outlines to chase.
      const rows = Math.ceil(card.chips.length / 2), gap = 16, cw = (inner - gap) / 2, rh = room(rows, story ? 100 : 86, 170), ch = rh - gap;
      x.textBaseline = 'middle';
      card.chips.forEach((b, n) => {
        const cx = pad + (n % 2) * (cw + gap), cy = y + Math.floor(n / 2) * rh;
        panel(cx, cy, cw, ch, Math.min(ch / 2, 44), b.got ? T.acc : T.dim);
        x.fillStyle = b.got ? T.onAcc : T.muted; fit(up(b.name), Math.min(44, ch * 0.4), 700, cw - 64); x.fillText(up(b.name), cx + 32, cy + ch / 2 + 2);
      });
      x.textBaseline = 'top';
      y += rows * rh - gap;
    }
    return y;
  };

  // The cover has no table, so it gets its own fingerprint: one bar a week of the year, or a day of the month or week, by time out.
  const pulse = (y, avail) => {
    const h = Math.max(100, Math.min(520, avail - 70)), s = Y.span, start = s ? s.from : Date.UTC(Y.year, 0, 1) / DAY, wk = new Array(s ? s.to - s.from : 53).fill(0), N = wk.length;
    for (const [d, v] of Y.byDay) { const k = s ? d - start : Math.floor((d - start) / 7); if (k >= 0 && k < N) wk[k] += v.sec; }
    const max = Math.max(...wk, 1), gap = N < 12 ? 18 : 5, w = (inner - gap * (N - 1)) / N, base = y + avail - 50;
    wk.forEach((v, k) => {
      const bh = v ? Math.max(w, (v / max) * h) : 4;
      x.fillStyle = v ? T.acc : T.dim; x.globalAlpha = v ? 0.4 + 0.6 * (v / max) : 1;
      x.beginPath(); x.roundRect(pad + k * (w + gap), base - bh, w, bh, Math.min(w / 2, bh / 2, 24)); x.fill();
    });
    x.globalAlpha = 1; x.fillStyle = T.muted; font(24, 600);
    x.fillText(up(!s ? 'Jan' : s.unit === 'week' ? 'Mon' : '1'), pad, base + 16); x.textAlign = 'right'; x.fillText(up(!s ? 'Dec' : s.unit === 'week' ? 'Sun' : String(N)), W - pad, base + 16); x.textAlign = 'left';
  };

  // Measure first (these strokes are painted over), then lay the card out for real:
  // spare room is shared above and below the body.
  const heroH = hero(0), y0 = top;
  const avail = bottom - (y0 + heroH), spare = blocks ? Math.max(0, (avail - (body(0, avail))) / 2) : 0;

  x.fillStyle = T.bg; x.fillRect(0, 0, W, H);
  if (T.glow) {
    // Stepped rings, not a gradient: browsers dither gradients, and the noise makes the PNG several times the size.
    x.fillStyle = `${T.glow}02`;
    for (let r = 820; r > 0; r -= 820 / 36) { x.beginPath(); x.arc(W - 100, top + 80, r, 0, 7); x.fill(); }
  }
  if (T.rings) { // two big quiet circles, so a colour block is not just a flat fill
    x.fillStyle = '#ffffff2e'; x.beginPath(); x.arc(W - 40, top - 40, 380, 0, 7); x.fill();
    x.fillStyle = '#00000014'; x.beginPath(); x.arc(60, H - 80, 300, 0, 7); x.fill();
  }
  if (look === 'receipt') { // torn paper edges
    x.fillStyle = '#d9d4c7';
    for (let k = 0; k < W; k += 36) for (const e of [0, H]) { x.beginPath(); x.moveTo(k, e); x.lineTo(k + 18, e ? e - 18 : 18); x.lineTo(k + 36, e); x.fill(); }
  }
  if (T.halftone && card.big) { x.fillStyle = T.halftone; halftone(x, W - 150, y0 + 115, story ? 170 : 120, story ? 22 : 18, T.sun); }
  if (band) {
    // The club band: badge, name, and the card's place in the story.
    x.fillStyle = T.band; x.fillRect(0, 0, W, band);
    const bs = story ? 96 : 72;
    if (mark) x.drawImage(mark, pad, (band - bs) / 2, bs, bs);
    x.textBaseline = 'middle';
    x.fillStyle = CREAM; font(story ? 56 : 44, 800, true); x.fillText('PUNERUNNERS', pad + bs + 24, band / 2 + 2);
    x.textAlign = 'right'; x.fillStyle = '#E8C9B5'; font(28, 600); x.fillText(`${String(i + 1).padStart(2, '0')} / ${String(card.total).padStart(2, '0')}`, W - pad, band / 2); x.textAlign = 'left';
    x.textBaseline = 'top';
    x.fillStyle = SAFFRON; x.fillRect(0, band, W * card.pos, 8);
  } else {
    // A thin progress line, like a story.
    x.fillStyle = T.dim; x.fillRect(pad, story ? 120 : 56, inner, 4);
    x.fillStyle = T.acc; x.fillRect(pad, story ? 120 : 56, inner * card.pos, 4);
  }

  hero(y0);
  if (blocks) body(y0 + heroH + spare, avail); else pulse(y0 + heroH, avail);
  if (card.foot) { x.fillStyle = T.kick || T.soft; font(story ? 44 : 38, 600, true); x.fillText(up(card.foot), pad, H - (story ? 300 : 170)); }

  x.fillStyle = T.muted; font(26, 500);
  x.fillText('runcal.link/stravawrap2026', pad, H - (story ? 110 : 70));
  x.textAlign = 'right'; x.fillText('Powered by PunRunners', W - pad, H - (story ? 110 : 70)); x.textAlign = 'left';
  return await new Promise((res) => c.toBlob(res, 'image/png'));
}

// H.264 is asked for by name: left to itself Chrome records VP9, which phones and chat apps often refuse.
const VIDEO = ['video/mp4;codecs=avc1.42E028', 'video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
const SOUND = ['video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'];
// Films whatever paint(x, ms) draws for total ms, off a canvas while it plays, so making it takes
// as long as watching it. sound: { ctx, file } for a song under it, or nothing.
export async function film([W, H], total, paint, sound = null) {
  const mime = (sound ? SOUND : VIDEO).find((t) => MediaRecorder.isTypeSupported(t));
  if (!mime) throw new Error('This browser cannot record video.');
  let song = null;
  if (sound) {
    try { song = await sound.ctx.decodeAudioData(await sound.file.arrayBuffer()); } catch { throw new Error('This browser cannot read that song. Try an MP3 or M4A.'); }
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  // On the page, though out of sight: some browsers record nothing from a canvas that is not.
  c.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:.01;pointer-events:none';
  document.body.append(c);
  const x = c.getContext('2d');
  let rec;
  try {
    paint(x, 0);
    const tracks = c.captureStream(30).getVideoTracks();
    if (song) {
      // The song goes to the recording only, not the speakers: looped if short, faded out at the end.
      const src = sound.ctx.createBufferSource(), gain = sound.ctx.createGain(), out = sound.ctx.createMediaStreamDestination(), end = sound.ctx.currentTime + total / 1000;
      src.buffer = song; src.loop = true; src.connect(gain).connect(out);
      gain.gain.setValueAtTime(1, Math.max(sound.ctx.currentTime, end - 1)); gain.gain.linearRampToValueAtTime(0, end);
      src.start(); tracks.push(...out.stream.getAudioTracks());
    }
    rec = new MediaRecorder(new MediaStream(tracks), { mimeType: mime, videoBitsPerSecond: 5e6 });
    const chunks = [];
    rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    const done = new Promise((res, rej) => { rec.onstop = res; rec.onerror = (e) => rej(e.error || new Error('Could not record the video.')); });
    rec.start();
    const t0 = performance.now();
    await new Promise((res, rej) => {
      const tick = (now) => {
        try {
          const t = Math.max(0, now - t0); // a frame's clock can read a hair before t0
          paint(x, t);
          if (t < total) requestAnimationFrame(tick); else res();
        } catch (e) { rej(e); }
      };
      requestAnimationFrame(tick);
    });
    rec.stop(); await done;
    return new Blob(chunks, { type: mime.split(';')[0] });
  } finally { if (rec && rec.state !== 'inactive') rec.stop(); c.remove(); }
}

// The cards as one quick video: each pushes the one before it off to the left.
export async function wrapVideo(blobs, size, onCard = () => {}, sound = null, per = 1100, slide = 260) {
  const pics = await Promise.all(blobs.map((b) => createImageBitmap(b))), W = WRAP_SIZES[size][0];
  try {
    // The last card holds a moment longer.
    return await film(WRAP_SIZES[size], blobs.length * per + 500, (x, t) => {
      const i = Math.min(pics.length - 1, Math.floor(t / per)), into = t - i * per;
      const k = i && into < slide ? 1 - (1 - into / slide) ** 3 : 1;
      if (k < 1) x.drawImage(pics[i - 1], -W * k, 0);
      x.drawImage(pics[i], W * (1 - k), 0);
      onCard(i);
    }, sound);
  } finally { pics.forEach((p) => p.close()); }
}
