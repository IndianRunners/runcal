// A year, a month or a week of activities as a story of cards: the Strava Wrap at /stravawrap2026.
// Rows come from RunCal's own synced activities or from the runner's Strava export,
// read in the browser. Every number is a sum, a maximum or a count of real rows.
import { RUN_TYPES } from './plan.js';

const IST = 330 * 60000, DAY = 86400000;
export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const RIDE = ['Ride', 'VirtualRide', 'EBikeRide', 'GravelRide', 'MountainBikeRide', 'EMountainBikeRide', 'Velomobile', 'Handcycle'];
export const KINDS = [['run', 'Runs', RUN_TYPES], ['ride', 'Rides', RIDE], ['walk', 'Walks', ['Walk', 'Hike']], ['swim', 'Swims', ['Swim']]];
export const kindOf = (t) => (KINDS.find(([, , ts]) => ts.includes(t)) || [null])[0];

// ---- The Strava export -------------------------------------------------------

// RFC 4180: quoted fields may hold commas, quotes ("") and line breaks.
export function parseCSV(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}

const MON = Object.fromEntries(MONTHS.map((m, i) => [m.toLowerCase(), i]));
// Strava writes "Jan 3, 2026, 1:23:45 AM" in UTC; some exports use "2026-01-03 01:23:45".
export function exportDate(s) {
  s = String(s || '').trim();
  let m = /^([A-Za-z]{3})[a-z]*\.? (\d{1,2}), (\d{4}),? (\d{1,2}):(\d{2}):(\d{2})\s*([AP]M)?/i.exec(s);
  if (m && MON[m[1].toLowerCase()] !== undefined) {
    let h = Number(m[4]) % 12; if ((m[7] || '').toUpperCase() === 'PM') h += 12; if (!m[7]) h = Number(m[4]);
    return Date.UTC(Number(m[3]), MON[m[1].toLowerCase()], Number(m[2]), h, Number(m[5]), Number(m[6]));
  }
  m = /^(\d{1,2}) ([A-Za-z]{3})[a-z]*\.? (\d{4}),? (\d{1,2}):(\d{2}):(\d{2})/.exec(s);
  if (m && MON[m[2].toLowerCase()] !== undefined) return Date.UTC(Number(m[3]), MON[m[2].toLowerCase()], Number(m[1]), Number(m[4]), Number(m[5]), Number(m[6]));
  m = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/.exec(s);
  return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])) : null;
}

const num = (v) => { const n = Number(String(v ?? '').replace(/,/g, '')); return Number.isFinite(n) ? n : null; };
// activities.csv into the rows RunCal stores. "Distance" and "Elapsed Time" appear twice:
// first in the activity's own units, later in metres and seconds, which we take.
export function fromExport(text) {
  const rows = parseCSV(text.replace(/^\uFEFF/, ''));
  const head = (rows[0] || []).map((h) => h.trim().toLowerCase());
  const at = (n) => head.reduce((a, h, i) => (h === n ? [...a, i] : a), []);
  const [iDate] = at('activity date'), [iType] = at('activity type'), [iName] = at('activity name');
  if (iDate === undefined || iType === undefined) throw new Error('That is not Strava’s activities.csv. Drop the ZIP Strava emailed you, or the activities.csv inside it.');
  const dist = at('distance'), [iMove] = at('moving time'), elapsed = at('elapsed time'), [iUp] = at('elevation gain'), [iGear] = at('activity gear');
  const out = [];
  for (const r of rows.slice(1)) {
    const t = exportDate(r[iDate]);
    if (t === null || !r[iType]) continue;
    const type = r[iType].replace(/\s+/g, '');
    const metres = dist.length > 1 ? num(r[dist[dist.length - 1]]) : null;
    const first = num(r[dist[0]]);
    out.push({
      sport_type: type, name: (r[iName] || '').trim(), started_at: new Date(t).toISOString(),
      // One distance column only: km, except a swim in metres.
      distance_m: metres !== null && metres >= 0 ? metres : first === null ? 0 : type === 'Swim' && first > 30 ? first : first * 1000,
      moving_time_s: num(r[iMove]) || num(r[elapsed[elapsed.length - 1]]) || 0,
      elevation_m: num(r[iUp]) || 0, gear: iGear === undefined ? '' : (r[iGear] || '').trim(),
    });
  }
  if (!out.length) throw new Error('No activities in that file.');
  return out;
}

// One file out of a ZIP without reading the rest: the central directory at the
// end says where it is. ZIP64 too, so a many-gigabyte export works.
// A ZIP of files as they are (stored, not compressed: PNGs are already packed), so
// "download all" is one file instead of a burst of downloads the browser may block.
export function zipOf(files) {
  const T = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
  const crc = (b) => { let c = -1; for (const v of b) c = T[(c ^ v) & 255] ^ (c >>> 8); return ~c >>> 0; };
  const enc = new TextEncoder(), parts = [], dir = [];
  let off = 0;
  for (const { name, bytes } of files) {
    const n = enc.encode(name), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46)), sum = crc(bytes);
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint32(14, sum, true); h.setUint32(18, bytes.length, true); h.setUint32(22, bytes.length, true); h.setUint16(26, n.length, true);
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint32(16, sum, true); c.setUint32(20, bytes.length, true); c.setUint32(24, bytes.length, true); c.setUint16(28, n.length, true); c.setUint32(42, off, true);
    parts.push(h, n, bytes); dir.push(c, n); off += 30 + n.length + bytes.length;
  }
  const size = dir.reduce((t, d) => t + d.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...dir, end], { type: 'application/zip' });
}

export async function fromZip(file, wanted = /(^|\/)activities\.csv$/i) {
  const dv = async (a, b) => new DataView(await file.slice(a, b).arrayBuffer());
  const u64 = (d, o) => d.getUint32(o, true) + d.getUint32(o + 4, true) * 2 ** 32;
  const tl = Math.min(file.size, 65557 + 20), tail = await dv(file.size - tl, file.size);
  let e = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('That ZIP is incomplete. Download it again from Strava’s email.');
  let n = tail.getUint16(e + 10, true), size = tail.getUint32(e + 12, true), off = tail.getUint32(e + 16, true);
  if (n === 0xffff || size === 0xffffffff || off === 0xffffffff) {
    const z = await dv(u64(tail, e - 20 + 8), u64(tail, e - 20 + 8) + 56);
    n = u64(z, 32); size = u64(z, 40); off = u64(z, 48);
  }
  const cd = await dv(off, off + size), dec = new TextDecoder();
  for (let p = 0, k = 0; k < n && p + 46 <= cd.byteLength; k++) {
    const nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true);
    const name = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl));
    if (wanted.test(name)) {
      let comp = cd.getUint32(p + 20, true), lo = cd.getUint32(p + 42, true);
      for (let x = p + 46 + nl; x + 4 <= p + 46 + nl + xl;) {
        const id = cd.getUint16(x, true), len = cd.getUint16(x + 2, true);
        if (id === 1) { let q = x + 4; if (cd.getUint32(p + 24, true) === 0xffffffff) q += 8; if (comp === 0xffffffff) { comp = u64(cd, q); q += 8; } if (lo === 0xffffffff) lo = u64(cd, q); }
        x += 4 + len;
      }
      const lh = await dv(lo, lo + 30), start = lo + 30 + lh.getUint16(26, true) + lh.getUint16(28, true);
      const body = file.slice(start, start + comp);
      const method = cd.getUint16(p + 10, true);
      const stream = method === 0 ? body.stream() : body.stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return await new Response(stream).text();
    }
    p += 46 + nl + xl + cl;
  }
  throw new Error('No activities.csv in that ZIP. Is it the archive Strava emailed you?');
}

// ---- The year -----------------------------------------------------------------

const ist = (iso) => new Date(Date.parse(iso) + IST);
const dayNo = (iso) => Math.floor((Date.parse(iso) + IST) / DAY);
const yearOf = (iso) => ist(iso).getUTCFullYear();
export const yearsIn = (acts) => [...new Set(acts.map((a) => yearOf(a.started_at)))].sort((a, b) => b - a);
// The months or weeks (Monday to Sunday) that have activities, newest first, as day numbers in India time.
export function spansIn(acts, unit) {
  const starts = new Set(acts.map((a) => { const d = dayNo(a.started_at), t = ist(a.started_at); return unit === 'week' ? d - ((d + 3) % 7) : d - t.getUTCDate() + 1; }));
  return [...starts].sort((a, b) => b - a).map((from) => {
    const t = new Date(from * DAY), y = t.getUTCFullYear(), m = t.getUTCMonth();
    if (unit === 'month') return { unit, from, to: Date.UTC(y, m + 1, 1) / DAY, prev: Date.UTC(y, m - 1, 1) / DAY, year: y, big: MONTHS[m], label: `${MONTHS[m]} ${y}`, before: MONTHS[(m + 11) % 12] };
    const e = new Date((from + 6) * DAY), a = t.getUTCDate(), b = e.getUTCDate(), em = e.getUTCMonth();
    return { unit, from, to: from + 7, prev: from - 7, year: y, big: `${a}–${b}`, label: `${a}${em === m ? '' : ` ${MONTHS[m]}`}–${b} ${MONTHS[em]} ${e.getUTCFullYear()}`, before: 'the week before' };
  });
}
const inKind = (a, k) => k === 'all' || kindOf(a.sport_type) === k;

// Badges: plain rules on the year's own rows.
const BADGES = [
  ['First 5K', (Y) => Y.runs.some((a) => a.distance_m >= 5000)],
  ['10K club', (Y) => Y.runs.some((a) => a.distance_m >= 10000)],
  ['Half marathon', (Y) => Y.runs.some((a) => a.distance_m >= 21097)],
  ['Marathon', (Y) => Y.runs.some((a) => a.distance_m >= 42195)],
  ['Ultra', (Y) => Y.runs.some((a) => a.distance_m > 42195 * 1.01)],
  ['Century ride', (Y) => Y.rides.some((a) => a.distance_m >= 100000)],
  ['Everest climbed', (Y) => Y.up >= 8849],
  ['Week streak', (Y) => Y.streak >= 7],
  ['Month streak', (Y) => Y.streak >= 30],
  ['100 active days', (Y) => Y.days >= 100],
  ['Every month', (Y) => Y.months.every((m) => m.n > 0)],
  ['Early bird', (Y) => Y.early >= 20],
];
const MARKS = [100, 250, 500, 1000, 1500, 2000, 2500, 3000, 4000, 5000, 7500, 10000];

// span: a month or week from spansIn, in place of the whole year.
export function wrapOf(all, year, kind = 'all', span = null, now = Date.now()) {
  const within = (a, from, to) => { const d = dayNo(a.started_at); return d >= from && d < to; };
  // A month or week still running is set against the same days of the one before, not all of it.
  const today = dayNo(new Date(now).toISOString()), live = !!span && today < span.to - 1, gone = live ? today - span.from + 1 : span ? span.to - span.from : 0;
  const acts = all.filter((a) => (span ? within(a, span.from, span.to) : yearOf(a.started_at) === year) && inKind(a, kind)).sort((a, b) => Date.parse(a.started_at) - Date.parse(b.started_at));
  if (!acts.length) return null;
  const km = acts.reduce((s, a) => s + a.distance_m, 0) / 1000;
  const sec = acts.reduce((s, a) => s + a.moving_time_s, 0);
  const up = acts.reduce((s, a) => s + (a.elevation_m || 0), 0);
  const byDay = new Map();
  for (const a of acts) { const d = dayNo(a.started_at); const v = byDay.get(d) || { km: 0, sec: 0 }; v.km += a.distance_m / 1000; v.sec += a.moving_time_s; byDay.set(d, v); }
  const ds = [...byDay.keys()].sort((a, b) => a - b);
  let streak = 0, streakEnd = null, cur = 0;
  ds.forEach((d, i) => { cur = i && d === ds[i - 1] + 1 ? cur + 1 : 1; if (cur > streak) { streak = cur; streakEnd = d; } });
  const months = MONTHS.map(() => ({ km: 0, sec: 0, n: 0 }));
  for (const a of acts) { const m = months[ist(a.started_at).getUTCMonth()]; m.km += a.distance_m / 1000; m.sec += a.moving_time_s; m.n += 1; }
  const byKm = km > 0;
  const best = months.reduce((b, m, i) => ((byKm ? m.km : m.sec) > (byKm ? months[b].km : months[b].sec) ? i : b), 0);
  // Weeks Monday to Sunday.
  const weeks = new Map();
  for (const [d, v] of byDay) { const w = d - ((d + 3) % 7); weeks.set(w, (weeks.get(w) || 0) + v.km); }
  const bigWeek = [...weeks].reduce((b, w) => (w[1] > (b?.[1] ?? -1) ? w : b), null);
  const bigDay = [...byDay].reduce((b, d) => (d[1].km > (b?.[1].km ?? -1) ? d : b), null);
  const dow = Array(7).fill(0), slot = { 'before 7 am': 0, morning: 0, afternoon: 0, evening: 0, night: 0 };
  let early = 0, weekend = 0;
  for (const a of acts) {
    const t = ist(a.started_at), h = t.getUTCHours();
    dow[t.getUTCDay()] += 1; if (t.getUTCDay() === 0 || t.getUTCDay() === 6) weekend += 1;
    if (h >= 4 && h < 7) early += 1;
    slot[h >= 4 && h < 7 ? 'before 7 am' : h < 12 && h >= 7 ? 'morning' : h >= 12 && h < 17 ? 'afternoon' : h >= 17 && h < 21 ? 'evening' : 'night'] += 1;
  }
  const mix = KINDS.map(([k, label, ts]) => {
    const r = acts.filter((a) => ts.includes(a.sport_type));
    return { k, label, n: r.length, km: r.reduce((s, a) => s + a.distance_m, 0) / 1000, sec: r.reduce((s, a) => s + a.moving_time_s, 0) };
  }).filter((m) => m.n).sort((a, b) => b.sec - a.sec);
  const otherN = acts.filter((a) => !kindOf(a.sport_type)).length;
  const longest = KINDS.map(([k]) => acts.filter((a) => kindOf(a.sport_type) === k).reduce((b, a) => (a.distance_m > (b?.distance_m ?? 0) ? a : b), null)).filter(Boolean);
  const longTime = acts.reduce((b, a) => (a.moving_time_s > b.moving_time_s ? a : b));
  const climb = acts.reduce((b, a) => ((a.elevation_m || 0) > (b.elevation_m || 0) ? a : b));
  // Fastest ride of 20 km or more, by its own average speed.
  const fastRide = acts.filter((a) => RIDE.includes(a.sport_type) && a.distance_m >= 20000 && a.moving_time_s > 0)
    .reduce((b, a) => (a.distance_m / a.moving_time_s > (b ? b.distance_m / b.moving_time_s : 0) ? a : b), null);
  // The day each round total was crossed.
  const marks = []; let run = 0;
  for (const a of acts) { const before = run; run += a.distance_m / 1000; for (const m of MARKS) if (before < m && run >= m) marks.push({ km: m, at: a.started_at }); }
  const gear = [...acts.reduce((g, a) => (a.gear ? g.set(a.gear, { km: (g.get(a.gear)?.km || 0) + a.distance_m / 1000, n: (g.get(a.gear)?.n || 0) + 1 }) : g), new Map())]
    .map(([name, v]) => ({ name, ...v })).sort((a, b) => b.km - a.km).slice(0, 3);
  const prev = all.filter((a) => (span ? within(a, span.prev, live ? Math.min(span.prev + gone, span.from) : span.from) : yearOf(a.started_at) === year - 1) && inKind(a, kind));
  const Y = {
    year, kind, span, live, gone, acts, n: acts.length, km, sec, up, days: byDay.size, byDay, streak, streakEnd, months, best, bigWeek, bigDay,
    favDay: DOW[dow.indexOf(Math.max(...dow))], favSlot: Object.entries(slot).sort((a, b) => b[1] - a[1])[0][0], early, weekend: weekend / acts.length,
    mix, otherN, longest, longTime, climb, fastRide, marks, gear, first: acts[0],
    runs: acts.filter((a) => RUN_TYPES.includes(a.sport_type)), rides: acts.filter((a) => RIDE.includes(a.sport_type)),
    prev: prev.length ? { n: prev.length, km: prev.reduce((s, a) => s + a.distance_m, 0) / 1000, sec: prev.reduce((s, a) => s + a.moving_time_s, 0) } : null,
  };
  Y.badges = BADGES.map(([name, test]) => ({ name, got: test(Y) }));
  return Y;
}

// ---- Words --------------------------------------------------------------------

export const nf = (v, d = 0) => Number(v).toLocaleString('en-IN', { maximumFractionDigits: d, minimumFractionDigits: 0 });
export const fkm = (v) => nf(v, v < 100 ? 1 : 0);
export const fdur = (s) => { const h = Math.floor(s / 3600), m = Math.round((s % 3600) / 60); return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m} min`; };
export const fday = (iso) => { const t = ist(iso); return `${t.getUTCDate()} ${MONTHS[t.getUTCMonth()]}`; };
const fdayNo = (d) => fday(new Date(d * DAY - IST).toISOString());
const dist = (a) => (a.sport_type === 'Swim' && a.distance_m < 10000 ? `${nf(a.distance_m)} m` : `${fkm(a.distance_m / 1000)} km`);
const NOUN = { run: 'run', ride: 'ride', walk: 'walk', swim: 'swim' };

// Facts set against fixed numbers only: Everest's height, the Earth's girth, a marathon.
function compare(Y) {
  const out = [];
  if (Y.up >= 885) out.push([`${nf(Y.up / 8849, 1)}×`, 'Mount Everest, base to summit (8,849 m)']);
  if (Y.km >= 400) out.push([`${nf((Y.km / 40075) * 100, 1)}%`, 'of the way around the Earth']);
  if (Y.km >= 42.2) out.push([nf(Y.km / 42.195), 'marathons, end to end']);
  if (Y.sec >= 86400) out.push([nf(Y.sec / 86400, 1), 'whole days in motion']);
  return out;
}

// The month or week as cards: the mileage tracker in place of the year's calendar, months and badges.
function spanCards(Y, name) {
  const { unit, from, to, label, big, before } = Y.span, who = name ? `${name}’s` : 'Your', len = to - from, C = [];
  C.push({ id: 'intro', kicker: `${who} ${unit} · ${label}`, big, title: 'in motion', foot: `${nf(Y.n)} ${Y.n === 1 ? 'activity' : 'activities'}. Swipe →` });
  C.push({ id: 'totals', kicker: label, big: fkm(Y.km), unit: 'km', grid: [[fdur(Y.sec), 'moving'], [nf(Y.n), Y.n === 1 ? 'activity' : 'activities'], [nf(Y.up), 'metres climbed'], [`${Y.days} of ${len}`, 'days active']] });
  // Mileage is one sport's: running where there is any, or else the sport that covered the most ground.
  const lead = Y.mix.find((m) => m.k === 'run' && m.km > 0) || [...Y.mix].sort((a, b) => b.km - a.km)[0];
  if (lead?.km > 0) {
    const day = Array(len).fill(0), noun = `${NOUN[lead.k]} mileage`;
    for (const a of Y.acts) if (kindOf(a.sport_type) === lead.k) day[dayNo(a.started_at) - from] += a.distance_m / 1000;
    let sum = 0;
    const total = day.map((v, i) => (i < Y.gone ? (sum += v) : 0)), top = day.indexOf(Math.max(...day));
    const labels = day.map((_, i) => (unit === 'week' ? 'MTWTFSS'[i] : i === 0 || (i + 1) % 5 === 0 ? String(i + 1) : ''));
    const show = (vs) => (unit === 'week' ? vs.map((v) => (v ? fkm(v) : '')) : null);
    C.push({ id: 'mileage', kicker: `Your ${noun}`, title: `${fkm(lead.km)} km, day by day`, sub: `Biggest day: ${fkm(day[top])} km on ${fdayNo(from + top)}`, bars: day, labels, show: show(day), best: top });
    C.push({ id: 'tracker', kicker: 'Mileage tracker', title: `${fkm(lead.km)} km ${Y.live ? 'so far' : 'in all'}`, sub: `The running total${Y.live ? `, ${to - from - Y.gone} ${to - from - Y.gone === 1 ? 'day' : 'days'} to go` : ''}`, bars: total, labels, show: show(total), best: Y.gone - 1 });
  }
  if (Y.mix.length > 1) {
    const tot = Y.mix.reduce((s, m) => s + m.sec, 0) || 1;
    C.push({ id: 'mix', kicker: 'Your top sport', title: `${Y.mix[0].label} led the ${unit}`, meters: Y.mix.map((m) => [m.label, m.sec / tot, `${nf(m.n)} · ${fkm(m.km)} km · ${fdur(m.sec)}`]) });
  }
  if (unit === 'week') C.push({ id: 'log', kicker: 'Everything you did', rows: Y.acts.map((a) => [a.name || a.sport_type, a.distance_m > 0 ? dist(a) : fdur(a.moving_time_s), `${DOW[ist(a.started_at).getUTCDay()]} · ${fdur(a.moving_time_s)}`]) });
  else {
    C.push({ id: 'longest', kicker: 'Your longest', rows: [...Y.longest.map((a) => [`Longest ${NOUN[kindOf(a.sport_type)]}`, dist(a), `${a.name || ''} · ${fday(a.started_at)}`]),
      ['Most time out', fdur(Y.longTime.moving_time_s), `${Y.longTime.name || ''} · ${fday(Y.longTime.started_at)}`],
      ...(Y.climb.elevation_m > 0 ? [['Biggest climb', `${nf(Y.climb.elevation_m)} m`, `${Y.climb.name || ''} · ${fday(Y.climb.started_at)}`]] : [])] });
    C.push({ id: 'habits', kicker: 'Your habits', big: String(Y.streak), unit: Y.streak === 1 ? 'day' : 'days', sub: `longest streak, ended ${fdayNo(Y.streakEnd)}`,
      grid: [[Y.favDay.slice(0, 3), 'favourite day'], [Y.favSlot.replace('before 7 am', 'dawn'), 'favourite time'], [nf(Y.early), 'starts before 7 am'], [`${Math.round(Y.weekend * 100)}%`, 'on weekends']] });
  }
  if (Y.prev) C.push({ ...against(Y, before, fdur), ...(Y.live ? { sub: `The first ${Y.gone} ${Y.gone === 1 ? 'day' : 'days'} of each` } : {}) });
  C.push({ id: 'summary', kicker: 'Finisher card', title: `${name || 'You'} · ${label}`, rows: [['Distance', `${fkm(Y.km)} km`, ''], ['Time', fdur(Y.sec), ''], ['Activities', nf(Y.n), ''], ['Active days', `${Y.days} of ${len}`, ''], ['Climbed', `${nf(Y.up)} m`, ''], ['Longest streak', `${Y.streak} ${Y.streak === 1 ? 'day' : 'days'}`, '']] });
  return C;
}

// This year, month or week set against the one before it.
function against(Y, before, time) {
  const pc = (a, b) => (b ? `${a >= b ? '+' : '−'}${Math.abs(Math.round(((a - b) / b) * 100))}%` : '—');
  const main = Y.km > 0 && Y.prev.km > 0 ? pc(Y.km, Y.prev.km) : pc(Y.sec, Y.prev.sec);
  return { id: 'yoy', kicker: `Against ${before}`, big: main, title: main.startsWith('+') ? 'You went further' : `A different kind of ${Y.span?.unit || 'year'}`,
    rows: [['Distance', pc(Y.km, Y.prev.km), `${fkm(Y.km)} vs ${fkm(Y.prev.km)} km`], ['Time', pc(Y.sec, Y.prev.sec), `${time(Y.sec)} vs ${time(Y.prev.sec)}`], ['Activities', pc(Y.n, Y.prev.n), `${nf(Y.n)} vs ${nf(Y.prev.n)}`]] };
}

// The cards, as data. lib/wrapcard.js draws them.
export function cards(Y, name) {
  if (Y.span) return spanCards(Y, name);
  const who = name ? `${name}’s` : 'Your';
  const C = [{ id: 'intro', kicker: `${who} ${Y.year}`, big: String(Y.year), title: 'in motion', foot: `${nf(Y.n)} activities. Swipe →` }];
  C.push({ id: 'totals', kicker: 'You covered', big: fkm(Y.km), unit: 'km', grid: [[nf(Y.sec / 3600), 'hours moving'], [nf(Y.n), 'activities'], [nf(Y.up), 'metres climbed'], [nf(Y.days), 'active days']] });
  if (Y.kind === 'all' && Y.mix.length > 1) {
    const tot = Y.mix.reduce((s, m) => s + m.sec, 0) || 1;
    C.push({ id: 'mix', kicker: 'Your top sport', title: `${Y.mix[0].label} led the year`, meters: Y.mix.map((m) => [m.label, m.sec / tot, `${nf(m.n)} · ${fkm(m.km)} km · ${nf(m.sec / 3600)} h`]) });
  }
  C.push({ id: 'days', kicker: `Every day of ${Y.year}`, title: `${nf(Y.days)} days you showed up`, cal: true });
  C.push({ id: 'longest', kicker: 'Your longest', rows: [...Y.longest.map((a) => [`Longest ${NOUN[kindOf(a.sport_type)]}`, dist(a), `${a.name || ''} · ${fday(a.started_at)}`]),
    ['Most time out', fdur(Y.longTime.moving_time_s), `${Y.longTime.name || ''} · ${fday(Y.longTime.started_at)}`]] });
  const peaks = [
    Y.climb.elevation_m > 0 && ['Biggest climb', `${nf(Y.climb.elevation_m)} m`, `${Y.climb.name || ''} · ${fday(Y.climb.started_at)}`],
    Y.fastRide && ['Fastest ride', `${nf((Y.fastRide.distance_m / Y.fastRide.moving_time_s) * 3.6, 1)} km/h`, `${dist(Y.fastRide)} · ${fday(Y.fastRide.started_at)}`],
    Y.bigWeek?.[1] > 0 && ['Biggest week', `${fkm(Y.bigWeek[1])} km`, `Week of ${fdayNo(Y.bigWeek[0])}`],
    Y.bigDay?.[1].km > 0 && ['Biggest day', `${fkm(Y.bigDay[1].km)} km`, fdayNo(Y.bigDay[0])],
  ].filter(Boolean);
  if (peaks.length) C.push({ id: 'peaks', kicker: 'Peaks', title: 'Farthest, highest, fastest', rows: peaks });
  const bm = Y.months[Y.best], byKm = Y.km > 0;
  C.push({ id: 'months', kicker: 'Month by month', title: `${MONTHS[Y.best]} was your month`, sub: `${byKm ? `${fkm(bm.km)} km` : fdur(bm.sec)} in ${bm.n} activities · active in ${Y.months.filter((m) => m.n).length} of 12 months`, bars: Y.months.map((m) => (byKm ? m.km : m.sec)), best: Y.best });
  C.push({ id: 'moments', kicker: 'Milestones', title: 'Moments that mattered', rows: [['First one', fday(Y.first.started_at), Y.first.name || ''], ...Y.marks.slice(-4).map((m) => [`Crossed ${nf(m.km)} km`, fday(m.at), ''])] });
  C.push({ id: 'habits', kicker: 'Your habits', big: String(Y.streak), unit: Y.streak === 1 ? 'day' : 'days', sub: `longest streak, ended ${fdayNo(Y.streakEnd)}`,
    grid: [[Y.favDay.slice(0, 3), 'favourite day'], [Y.favSlot.replace('before 7 am', 'dawn'), 'favourite time'], [nf(Y.early), 'starts before 7 am'], [`${Math.round(Y.weekend * 100)}%`, 'on weekends']] });
  if (Y.prev) C.push(against(Y, Y.year - 1, (v) => `${nf(v / 3600)} h`));
  if (Y.gear.length) C.push({ id: 'gear', kicker: 'Most worn', title: Y.gear[0].name, big: fkm(Y.gear[0].km), unit: 'km', rows: Y.gear.map((g) => [g.name, `${fkm(g.km)} km`, `${nf(g.n)} activities`]) });
  const facts = compare(Y);
  if (facts.length) C.push({ id: 'facts', kicker: 'Put another way', facts });
  C.push({ id: 'badges', kicker: 'Badges', title: `${Y.badges.filter((b) => b.got).length} of ${Y.badges.length} earned`, chips: [...Y.badges].sort((a, b) => b.got - a.got) });
  C.push({ id: 'summary', kicker: 'Finisher card', title: `${name || 'You'} · ${Y.year}`, rows: [['Distance', `${fkm(Y.km)} km`, ''], ['Time', `${nf(Y.sec / 3600)} h`, ''], ['Activities', nf(Y.n), ''], ['Best month', MONTHS[Y.best], ''], ['Longest streak', `${Y.streak} ${Y.streak === 1 ? 'day' : 'days'}`, ''], ['Badges', `${Y.badges.filter((b) => b.got).length} / ${Y.badges.length}`, '']] });
  return C;
}

export const wrapText = (Y, name) => (Y.span ? [`${name ? `${name}’s` : 'My'} ${Y.span.unit} in motion: ${Y.span.label}`, `${fkm(Y.km)} km · ${fdur(Y.sec)} · ${nf(Y.n)} ${Y.n === 1 ? 'activity' : 'activities'}`, `${Y.days} active ${Y.days === 1 ? 'day' : 'days'}`, 'runcal.link/stravawrap2026'] : [`${name ? `${name}’s` : 'My'} ${Y.year} in motion`, `${fkm(Y.km)} km · ${nf(Y.sec / 3600)} h · ${nf(Y.n)} activities`,
  `${nf(Y.days)} active days · longest streak ${Y.streak} ${Y.streak === 1 ? 'day' : 'days'}`, `Best month: ${MONTHS[Y.best]}`, 'runcal.link/stravawrap2026']).join('\n');

// Totals only, for a crew board: no routes, no times of day, no names of activities.
export function crewFile(Y, name) {
  return { v: 1, name: (name || 'Runner').slice(0, 30), year: Y.year, kind: Y.kind, span: Y.span?.label || '', km: Math.round(Y.km * 10) / 10, sec: Math.round(Y.sec), n: Y.n, up: Math.round(Y.up), days: Y.days };
}
export function readCrew(obj) {
  const ok = obj && obj.v === 1 && typeof obj.name === 'string' && ['km', 'sec', 'n', 'up', 'days', 'year'].every((k) => Number.isFinite(obj[k]) && obj[k] >= 0);
  return ok ? { name: obj.name.slice(0, 30), year: obj.year, kind: String(obj.kind || 'all'), span: String(obj.span || '').slice(0, 30), km: obj.km, sec: obj.sec, n: obj.n, up: obj.up, days: obj.days } : null;
}
