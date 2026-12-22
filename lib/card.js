import { k1, BY_TIME, receipt, title } from './recap.js';
// A runner's own race card, drawn in the browser: their first name, the race,
// the day and the days to go. Nothing is uploaded; the picture is theirs to share.
const W = 1080, H = 1350;

function wrap(ctx, text, max) {
  const out = []; let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > max && line) { out.push(line); line = word; } else line = next;
  }
  if (line) out.push(line);
  return out.slice(0, 4);
}

export async function raceCard({ first, race, where, when, days, distance }) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const font = (px, weight = 700) => { x.font = `${weight} ${px}px "Bricolage Grotesque", "Inter Tight", system-ui, sans-serif`; };
  x.fillStyle = '#121417'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#ff6b3d'; x.fillRect(0, 0, W, 14);

  x.textBaseline = 'top'; x.fillStyle = '#ff6b3d'; font(40, 700);
  x.fillText((first ? `${first} is running` : 'I am running').toUpperCase(), 80, 110);

  x.fillStyle = '#f6f5f1'; font(96, 800);
  let y = 180;
  for (const line of wrap(x, race, W - 160)) { x.fillText(line, 80, y); y += 106; }

  x.fillStyle = '#bcc0c6'; font(44, 500);
  y += 24; x.fillText([when, where].filter(Boolean).join('  ·  '), 80, y);
  if (distance) { y += 64; x.fillText(distance, 80, y); }

  if (days !== null && days >= 0) {
    x.fillStyle = '#ff6b3d'; font(300, 800);
    const n = String(days);
    x.fillText(n, 72, H - 520);
    const w = x.measureText(n).width;
    x.fillStyle = '#f6f5f1'; font(54, 700);
    x.fillText(days === 0 ? 'race day' : days === 1 ? 'day to go' : 'days to go', 96 + w, H - 330);
  }

  x.fillStyle = '#8a9098'; font(36, 500);
  x.fillText('runcal.link', 80, H - 110);
  return await new Promise((res) => c.toBlob(res, 'image/png'));
}

// The contact code for a lock screen: below the clock and above the buttons, on black.
export async function qrCard(rows, name) {
  const [W, H] = [1170, 2532], c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), cell = Math.floor(860 / (rows.length + 8)), side = cell * (rows.length + 8), left = (W - side) / 2, top = 1060;
  try { await document.fonts.ready; } catch {}
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  x.fillStyle = '#fff'; x.fillRect(left, top, side, side);
  x.fillStyle = '#000'; rows.forEach((r, i) => r.forEach((on, j) => { if (on) x.fillRect(left + (j + 4) * cell, top + (i + 4) * cell, cell, cell); }));
  const fam = `${getComputedStyle(document.documentElement).getPropertyValue('--font-display').trim() || 'system-ui'}, system-ui, sans-serif`;
  x.textAlign = 'center'; x.fillStyle = '#fff'; let px = 76;
  do x.font = `700 ${px--}px ${fam}`; while (px > 30 && x.measureText(name).width > 900);
  x.fillText(name, W / 2, top - 110);
  x.fillStyle = '#a1a1aa'; x.font = `500 38px ${fam}`; x.fillText('Scan to keep in touch', W / 2, top - 48);
  return new Promise((done) => c.toBlob(done, 'image/png'));
}

// Share the picture or video where the phone can, otherwise save it.
export const shareCard = (blob, name, text) => shareFile(new File([blob], `${name}.${blob.type.split('/')[1] || 'png'}`, { type: blob.type }), text);
export async function shareFile(file, text) {
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return 'shared'; }
  } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file); a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return 'saved';
}

// A week, month or quarter recap (see lib/recap.js), drawn the same way.
// Three sizes: story for Instagram stories and WhatsApp status, square for an
// Instagram post or WhatsApp channel, wide (16:9) for an X post, Reddit and links. Pure black, for OLED screens.
export const FORMATS = { square: [1080, 1080], story: [1080, 1920], wide: [1200, 675] };
const UNIT = { run: 'km run', ride: 'km ridden', hike: 'km hiked', walk: 'km walked', swim: 'km swum', strength: 'strength', other: 'other sports' };
const short = (h) => { const m = Math.round(h * 60); return m < 60 ? `${m}m` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m`; };

// The same period as a till receipt, on black. The barcode is real: a bar a day (or week), as wide as the minutes moved.
export async function receiptCard(r, first, format = 'square') {
  const [W, H] = FORMATS[format], { items, total } = receipt(r);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), PW = 640, pad = 44, line = 42, INK = '#1c1917', SOFT = '#78716c';
  const PH = 232 + (items.length + total.length) * line + 64 + (r.said[0] ? 58 : 0) + 178;
  const mono = (px, weight = 500) => { x.font = `${weight} ${px}px ui-monospace, Menlo, Consolas, monospace`; };
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  const k = Math.min((W * 0.84) / PW, (H * (format === 'story' ? 0.74 : 0.9)) / PH);
  x.translate(W / 2, H / 2); x.rotate(-0.02); x.scale(k, k); x.translate(-PW / 2, -PH / 2);
  // The paper, torn along the bottom.
  x.fillStyle = '#faf7f0'; x.beginPath(); x.moveTo(0, 0); x.lineTo(PW, 0); x.lineTo(PW, PH);
  for (let i = 1; i <= 32; i += 1) x.lineTo(PW - i * (PW / 32), PH - (i % 2 ? 12 : 0));
  x.closePath(); x.fill();
  x.textBaseline = 'top';
  let y = 44;
  const mid = (t, px, weight, color) => { do mono(px--, weight); while (px > 12 && x.measureText(t).width > PW - pad * 2); x.fillStyle = color; x.textAlign = 'center'; x.fillText(t, PW / 2, y); };
  const rule = () => { x.strokeStyle = SOFT; x.lineWidth = 2; x.setLineDash([8, 7]); x.beginPath(); x.moveTo(pad, y); x.lineTo(PW - pad, y); x.stroke(); };
  const row = ([a, b], weight) => {
    mono(25, weight); x.fillStyle = INK; x.textAlign = 'left'; x.fillText(a, pad, y); x.textAlign = 'right'; x.fillText(b, PW - pad, y); y += line;
  };
  mid('RUNCAL', 50, 800, INK); y += 70;
  mid(title(r, first), 26, 600, INK); y += 38;
  mid(r.label, 23, 500, SOFT); y += 52; rule(); y += 28;
  items.forEach((i) => row(i, 500)); y += 10; rule(); y += 28;
  total.forEach((t, i) => row(t, i ? 500 : 800)); y += 26;
  if (r.said[0]) { mid(r.said[0], 23, 600, '#c2410c'); y += 58; }
  const max = Math.max(...r.bars, 1), slot = (PW - pad * 2) / r.bars.length;
  x.fillStyle = INK; r.bars.forEach((m, i) => { const w = Math.max(1.5, (m / max) * slot * 0.82); x.fillRect(pad + i * slot + (slot - w) / 2, y, w, 76); });
  y += 92; mid('runcal.link', 22, 500, SOFT);
  return new Promise((done) => c.toBlob(done, 'image/png'));
}

export async function recapCard(r, first, format = 'square') {
  const [W, H] = FORMATS[format];
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  // The site's own fonts, as next/font named them.
  const css = getComputedStyle(document.documentElement);
  const fam = `${css.getPropertyValue('--font-display').trim() || '"Bricolage Grotesque"'}, ${css.getPropertyValue('--font-sans').trim() || 'system-ui'}, system-ui, sans-serif`;
  const font = (px, weight = 700) => { x.font = `${weight} ${Math.round(px)}px ${fam}`; };
  const fit = (text, px, weight, max, min = 20) => { font(px, weight); while (px > min && x.measureText(text).width > max) font(--px, weight); };
  try { await document.fonts.ready; } catch {}

  const wide = format === 'wide', story = format === 'story', pad = wide ? 64 : 88;
  const INK = '#ffffff', SOFT = '#a1a1aa', MUTED = '#5b5b63', ACC = '#ff6b3d', DIM = '#161618';
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  x.textBaseline = 'top';

  // Eyebrow: a small dot, then whose and when.
  const top = story ? 240 : wide ? 64 : 100;
  x.fillStyle = ACC; x.beginPath(); x.arc(pad + 7, top + (wide ? 11 : 15), wide ? 6 : 8, 0, 7); x.fill();
  x.fillStyle = SOFT; font(wide ? 24 : 32, 600);
  x.fillText(`${first ? `${first}’s` : 'My'} ${r.unit}  ·  ${r.label}`, pad + (wide ? 24 : 30), top);

  // The hero: runs when there are any, else the most kilometres, else the time.
  const dist = Object.entries(r.by).filter(([k]) => !BY_TIME.includes(k));
  const lead = r.by.run.n ? ['run', r.by.run] : dist.sort((a, b) => b[1].km - a[1].km).find(([, v]) => v.km > 0) || null;
  const [big, unit] = lead ? [k1(lead[1].km), UNIT[lead[0]]] : [short(r.hours), 'moving'];
  const heroY = top + (wide ? 70 : story ? 170 : 110);
  x.fillStyle = INK; fit(big, wide ? 160 : 250, 800, (wide ? 560 : W - pad * 2) - 160);
  x.fillText(big, pad - 6, heroY);
  x.fillStyle = SOFT; font(wide ? 30 : 44, 500);
  x.fillText(unit, pad, heroY + (wide ? 172 : 250));
  // What stands out, in the accent: true against their own history (lib/recap.js).
  if (r.said?.[0]) { x.fillStyle = ACC; fit(r.said[0], wide ? 22 : 32, 600, (wide ? 560 : W) - pad * 2); x.fillText(r.said[0], pad, heroY + (wide ? 214 : 312)); }

  // Up to four small numbers under a hairline.
  const n = lead?.[0] === 'run' ? r.by.run.n : r.count;
  const stats = [
    [String(n), lead?.[0] === 'run' ? (n === 1 ? 'run' : 'runs') : (n === 1 ? 'session' : 'sessions')],
    [short(r.hours), 'moving'],
    r.longest ? [`${k1(r.longest)} km`, 'longest run'] : null,
    r.best > 1 ? [`${r.best} days`, 'in a row'] : [String(r.active), r.active === 1 ? 'active day' : 'active days'],
  ].filter(Boolean);
  const others = Object.entries(r.by).filter(([k, v]) => k !== lead?.[0] && v.n)
    .map(([k, v]) => (BY_TIME.includes(k) ? `${short(v.h)} ${UNIT[k]}` : `${k1(v.km)} ${UNIT[k]}`)).join('   ·   ');

  let sx = pad, sy = heroY + (story ? 420 : 390), cols = story ? 2 : 4, cw = (W - pad * 2) / cols, rowH = 140;
  if (wide) { sx = 660; sy = 150; cols = 2; cw = (W - sx - pad) / 2; rowH = 104; }
  x.fillStyle = DIM; x.fillRect(sx, sy - (wide ? 28 : 30), W - sx - pad, 2);
  stats.forEach(([v, l], i) => {
    const cx = sx + (i % cols) * cw, cy = sy + Math.floor(i / cols) * rowH;
    x.fillStyle = INK; fit(v, wide ? 40 : 52, 700, cw - 24); x.fillText(v, cx, cy);
    x.fillStyle = MUTED; font(wide ? 21 : 27, 500); x.fillText(l, cx, cy + (wide ? 50 : 66));
  });
  // Other sports: under the hero when wide, under the numbers otherwise.
  const [ox, oy] = wide ? [pad, heroY + 256] : [sx, sy + Math.ceil(stats.length / cols) * rowH - 10];
  if (others) { x.fillStyle = SOFT; fit(`+ ${others}`, wide ? 22 : 30, 500, wide ? sx - pad - 40 : W - sx - pad, 14); x.fillText(`+ ${others}`, ox, oy); }

  // Bars: minutes moving, a day each for a week or month, a week each for a quarter.
  const bx = wide ? sx : pad, bwid = W - bx - pad;
  const bh = wide ? 110 : story ? 400 : 150;
  const by = H - (wide ? 104 : story ? 300 : 150) - bh;
  const max = Math.max(...r.bars, 0.001), gap = r.bars.length > 20 ? 6 : 12;
  const w = (bwid - gap * (r.bars.length - 1)) / r.bars.length;
  r.bars.forEach((v, i) => {
    const h = v > 0 ? Math.max(8, (v / max) * bh) : 4;
    x.fillStyle = v > 0 ? ACC : DIM;
    x.beginPath(); x.roundRect(bx + i * (w + gap), by + bh - h, w, h, Math.min(w / 2, 8)); x.fill();
  });
  if (r.unit === 'week') {
    x.fillStyle = MUTED; font(wide ? 18 : 24, 600); x.textAlign = 'center';
    'MTWTFSS'.split('').forEach((d, i) => x.fillText(d, bx + i * (w + gap) + w / 2, by + bh + 12));
    x.textAlign = 'left';
  }

  // The quiet footer.
  x.fillStyle = MUTED; font(wide ? 20 : 26, 500);
  const fy = H - (wide ? 48 : 76);
  x.fillText('runcal.link', pad, fy);
  x.textAlign = 'right'; x.fillText('Powered by PunRunners', W - pad, fy); x.textAlign = 'left';
  // toDataURL, not toBlob: Chrome sometimes never calls toBlob back when cards are redrawn quickly.
  return await (await fetch(c.toDataURL('image/png'))).blob();
}
