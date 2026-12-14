const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function parts(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  return {
    day: String(d.getUTCDate()),
    mon: MON[d.getUTCMonth()],
    year: d.getUTCFullYear(),
    dow: WD[d.getUTCDay()],
    monthKey: iso.slice(0, 7),
  };
}

export function longDate(iso) {
  const p = parts(iso);
  return `${p.dow} ${Number(p.day)} ${p.mon} ${p.year}`;
}

export function monthLabel(monthKey) {
  const p = parts(monthKey + '-01');
  return p.mon;
}

export function initials(name) {
  const bits = name.replace('.', '').split(' ').filter(Boolean);
  return (bits[0][0] + (bits[1] ? bits[1][0] : '')).toUpperCase();
}

export function avatarClass(name) {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 5;
  return `av av-${h + 1}`;
}

export function clockLabel(time) {
  const [h, m] = time.split(':').map(Number);
  const suffix = h >= 12 ? 'pm' : 'am';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, '0')} ${suffix}`;
}

function icsEscape(value) {
  return String(value)
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function stamp() {
  return new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

function wrap(lines) {
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RunCal//runcal.link//EN', 'CALSCALE:GREGORIAN', ...lines, 'END:VCALENDAR'].join('\r\n');
}

// All-day race event.
export function raceIcs(race) {
  const start = race.date.replace(/-/g, '');
  const next = new Date(race.date + 'T00:00:00Z');
  next.setUTCDate(next.getUTCDate() + 1);
  const end = next.toISOString().slice(0, 10).replace(/-/g, '');
  return wrap([
    'BEGIN:VEVENT',
    `UID:${race.slug}@runcal.link`,
    `DTSTAMP:${stamp()}`,
    `DTSTART;VALUE=DATE:${start}`,
    `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${icsEscape(race.name)}`,
    `LOCATION:${icsEscape(race.city + ', India')}`,
    `DESCRIPTION:${icsEscape(`${race.distances.join(', ')}. Race details: ${race.sourceUrl}`)}`,
    `URL:${race.sourceUrl}`,
    'END:VEVENT',
  ]);
}

// Timed shakeout. Stored as IST wall clock, written as UTC (IST has no DST).
function istToUtc(date, time, addMinutes = 0) {
  const [y, mo, d] = date.split('-').map(Number);
  const [h, mi] = time.split(':').map(Number);
  const utc = new Date(Date.UTC(y, mo - 1, d, h, mi));
  utc.setUTCMinutes(utc.getUTCMinutes() - 330 + addMinutes);
  return utc.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
}

export function shakeoutIcs(shakeout, race) {
  return wrap([
    'BEGIN:VEVENT',
    `UID:${shakeout.slug}@runcal.link`,
    `DTSTAMP:${stamp()}`,
    `DTSTART:${istToUtc(shakeout.date, shakeout.time)}`,
    `DTEND:${istToUtc(shakeout.date, shakeout.time, shakeout.durationMins)}`,
    `SUMMARY:${icsEscape(`Shakeout: ${shakeout.title}`)}`,
    `LOCATION:${icsEscape(shakeout.place)}`,
    `DESCRIPTION:${icsEscape(`${shakeout.note}${race ? ` Before ${race.name}.` : ''}`)}`,
    'END:VEVENT',
  ]);
}

export function downloadIcs(filename, text) {
  const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function mapsUrl(query) {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query);
}
