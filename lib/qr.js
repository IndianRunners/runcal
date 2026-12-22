// A QR code from text, as rows of true (dark) and false. Written from the QR standard (ISO/IEC 18004):
// bytes only, error correction M (a seventh of it can be hidden), versions 1 to 20, so up to 666 bytes.
const ECC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26]; // check bytes in each block
const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16];

// The field the check bytes are worked out in: powers of 2 modulo 0x11d.
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const mul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

function checks(data, n) {
  let gen = [1];
  for (let i = 0; i < n; i++) gen = [...gen, 0].map((g, j) => g ^ mul(j ? gen[j - 1] : 0, EXP[i]));
  const rest = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const lead = rest[i]; if (lead) gen.forEach((g, j) => { rest[i + j] ^= mul(g, lead); }); }
  return rest.slice(data.length);
}

const alignAt = (v) => {
  if (v === 1) return [];
  const n = Math.floor(v / 7) + 2, end = v * 4 + 10, step = Math.ceil((end - 6) / (n - 1) / 2) * 2;
  return [6, ...Array.from({ length: n - 1 }, (_, i) => end - (n - 2 - i) * step)];
};

const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
  (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];

// How hard a pattern is to read: long runs, solid squares, false corners, and too much of one colour.
function penalty(m) {
  const n = m.length; let p = 0, dark = 0;
  const lines = [...m, ...m.map((_, x) => m.map((r) => r[x]))].map((l) => l.map(Number).join(''));
  for (const l of lines) {
    for (const run of l.match(/0{5,}|1{5,}/g) || []) p += run.length - 2;
    for (let i = 0; i + 11 <= n; i++) { const s = l.slice(i, i + 11); if (s === '10111010000' || s === '00001011101') p += 40; }
  }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    dark += m[y][x];
    if (x && y && m[y][x] === m[y - 1][x] && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x - 1]) p += 3;
  }
  return p + Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
}

export function qr(text) {
  const bytes = [...new TextEncoder().encode(text)];
  // The smallest version that holds it.
  let v = 0, size, room, total;
  do {
    v += 1;
    if (v > 20) throw new Error('Too long for a QR code');
    size = v * 4 + 17;
    const al = alignAt(v).length;
    total = Math.floor((size * size - 3 * 64 - 31 - 2 * (size - 16) - (al ? (al * al - 3) * 25 - (al - 2) * 2 * 5 : 0) - (v > 6 ? 36 : 0)) / 8);
    room = total - ECC[v - 1] * BLOCKS[v - 1];
  } while (4 + (v > 9 ? 16 : 8) + bytes.length * 8 > room * 8);

  let bits = '0100' + bytes.length.toString(2).padStart(v > 9 ? 16 : 8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('');
  bits += '0'.repeat(Math.min(4, room * 8 - bits.length));
  bits += '0'.repeat((8 - (bits.length % 8)) % 8);
  const data = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
  for (let i = 0; data.length < room; i++) data.push(i % 2 ? 0x11 : 0xec);

  // Split into blocks, the last ones a byte longer, then dealt out like cards.
  const nb = BLOCKS[v - 1], short = Math.floor(room / nb), long = room % nb, blocks = [];
  for (let i = 0, at = 0; i < nb; i++) { const len = short + (i >= nb - long ? 1 : 0); blocks.push(data.slice(at, at + len)); at += len; }
  const ecc = blocks.map((b) => checks(b, ECC[v - 1])), out = [];
  for (let i = 0; i <= short; i++) for (const b of blocks) if (i < b.length) out.push(b[i]);
  for (let i = 0; i < ECC[v - 1]; i++) for (const e of ecc) out.push(e[i]);

  const m = Array.from({ length: size }, () => Array(size).fill(false)), set = Array.from({ length: size }, () => Array(size).fill(false));
  const put = (x, y, on) => { if (x >= 0 && y >= 0 && x < size && y < size) { m[y][x] = Boolean(on); set[y][x] = true; } };
  for (let i = 0; i < size; i++) { put(6, i, i % 2 === 0); put(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let y = -4; y <= 4; y++) for (let x = -4; x <= 4; x++) { const d = Math.max(Math.abs(x), Math.abs(y)); put(cx + x, cy + y, d !== 2 && d !== 4); }
  const al = alignAt(v), end = al.length - 1;
  al.forEach((cy, i) => al.forEach((cx, j) => {
    if ((i === 0 && j === 0) || (i === 0 && j === end) || (i === end && j === 0)) return;
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) put(cx + x, cy + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
  }));
  // Error level M is 00, so the format bits are the mask number and its check bits.
  const format = (mask) => {
    let r = mask; for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537);
    const f = ((mask << 10) | r) ^ 0x5412, bit = (i) => (f >> i) & 1;
    for (let i = 0; i < 6; i++) put(8, i, bit(i));
    put(8, 7, bit(6)); put(8, 8, bit(7)); put(7, 8, bit(8));
    for (let i = 9; i < 15; i++) put(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) put(size - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) put(8, size - 15 + i, bit(i));
    put(8, size - 8, 1);
  };
  format(0);
  if (v > 6) {
    let r = v; for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1f25);
    const info = (v << 12) | r;
    for (let i = 0; i < 18; i++) { const a = size - 11 + (i % 3), b = Math.floor(i / 3), on = (info >> i) & 1; put(a, b, on); put(b, a, on); }
  }
  // The bytes, two columns at a time from the right, up then down.
  const flow = [];
  for (let right = size - 1, up = true; right > 0; right -= 2, up = !up) {
    if (right === 6) right = 5;
    for (let k = 0; k < size; k++) for (const x of [right, right - 1]) { const y = up ? size - 1 - k : k; if (!set[y][x]) flow.push([x, y]); }
  }
  flow.forEach(([x, y], i) => { m[y][x] = i < out.length * 8 && Boolean((out[i >> 3] >> (7 - (i & 7))) & 1); });
  const plain = m.map((r) => [...r]);
  let best = Infinity, pick = null;
  MASKS.forEach((f, k) => {
    flow.forEach(([x, y]) => { m[y][x] = f(x, y) === 0 ? !plain[y][x] : plain[y][x]; });
    format(k);
    const p = penalty(m);
    if (p < best) { best = p; pick = m.map((r) => [...r]); }
  });
  return pick;
}
