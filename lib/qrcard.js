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
