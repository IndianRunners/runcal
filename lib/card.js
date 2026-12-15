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

// Share the picture where the phone can, otherwise save it.
export async function shareCard(blob, name, text) {
  const file = new File([blob], `${name}.png`, { type: 'image/png' });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return 'shared'; }
  } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = `${name}.png`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  return 'saved';
}
