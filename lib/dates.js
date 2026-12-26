// Dates are plain YYYY-MM-DD in India time. No time zones to get wrong.
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WDL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const d = (iso) => new Date(iso + 'T00:00:00Z');

// Undated (date_status 'tba') editions carry a null date. They read as this and
// sort after every dated edition, never before.
export const TBA = 'Date to be announced';
export const byDate = (a, b) => (a === b ? 0 : a === null ? 1 : b === null ? -1 : a.localeCompare(b));

export function todayIST(now = Date.now()) {
  return new Date(now + 330 * 60000).toISOString().slice(0, 10);
}
// The India day an instant falls on: a 05:00 IST run on Monday is Monday's.
export const istDay = (iso) => todayIST(Date.parse(iso));
// The start of the India week (Monday), month, quarter or year an instant falls in, as epoch ms.
const IST_MS = 330 * 60000, DAY_MS = 86400000;
export function startOfIST(unit, now = Date.now()) {
  const x = new Date(now + IST_MS);
  if (unit === 'year') return Date.UTC(x.getUTCFullYear(), 0, 1) - IST_MS;
  if (unit === 'quarter') return Date.UTC(x.getUTCFullYear(), x.getUTCMonth() - (x.getUTCMonth() % 3), 1) - IST_MS;
  if (unit === 'month') return Date.UTC(x.getUTCFullYear(), x.getUTCMonth(), 1) - IST_MS;
  return Math.floor((now + IST_MS + 3 * DAY_MS) / (7 * DAY_MS)) * 7 * DAY_MS - 3 * DAY_MS - IST_MS;
}
export function daysBetween(a, b) {
  return Math.round((d(b) - d(a)) / 86400000);
}
export function parts(iso) {
  const x = d(iso);
  return { day: x.getUTCDate(), mon: MON[x.getUTCMonth()], monLong: MONL[x.getUTCMonth()], year: x.getUTCFullYear(), dow: WD[x.getUTCDay()], dowLong: WDL[x.getUTCDay()] };
}
export const shortDate = (iso) => { if (!iso) return 'TBA'; const p = parts(iso); return `${p.day} ${p.mon}`; };
export const medDate = (iso) => { if (!iso) return TBA; const p = parts(iso); return `${p.dow} ${p.day} ${p.mon} ${p.year}`; };
export const longDate = (iso) => { if (!iso) return TBA; const p = parts(iso); return `${p.dowLong}, ${p.day} ${p.monLong} ${p.year}`; };
export const monthKey = (iso) => (iso ? iso.slice(0, 7) : 'tba');
export const monthName = (key) => { if (key === 'tba') return TBA; const p = parts(key + '-01'); return `${p.monLong} ${p.year}`; };
export const monthShort = (key) => (key === 'tba' ? 'TBA' : parts(key + '-01').mon);

export function inDays(n) {
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  if (n === -1) return 'yesterday';
  if (n > 0) return `in ${n} days`;
  return `${-n} days ago`;
}

// Registration state for an edition on a given day.
// kind: open | closing | opens | closed | unknown
export function regState(ed, today) {
  const { registration_opens: o, registration_closes: c } = ed;
  if (c && c < today) return { kind: 'closed', label: 'Entries closed', date: c };
  if (o && o > today) {
    const n = daysBetween(today, o);
    return { kind: 'opens', label: `Opens ${n <= 14 ? inDays(n) : shortDate(o)}`, date: o, days: n };
  }
  if (c) {
    const n = daysBetween(today, c);
    return { kind: n <= 7 ? 'closing' : 'open', label: n <= 14 ? `Closes ${inDays(n)}` : `Closes ${shortDate(c)}`, date: c, days: n };
  }
  if (o) return { kind: 'open', label: 'Entries open', date: o };
  return { kind: 'unknown', label: null };
}

// The Saturday and Sunday of this weekend. On a Sunday that is yesterday and today.
export function weekendOf(today) {
  const at = Date.parse(`${today}T00:00:00Z`);
  const day = new Date(at).getUTCDay();
  const iso = (n) => new Date(at + n * 864e5).toISOString().slice(0, 10);
  const sat = day === 0 ? -1 : 6 - day;
  return [iso(sat), iso(sat + 1)];
}
