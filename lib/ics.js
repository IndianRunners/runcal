// iCalendar output, shared by the per-race and whole-calendar feeds.
import { SITE } from './catalog';

const esc = (v) => String(v).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const ymd = (iso) => iso.replace(/-/g, '');
const plusDay = (iso) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); };

// Fold lines at 75 octets as RFC 5545 asks.
function fold(line) {
  const out = [];
  let s = line;
  while (Buffer.byteLength(s) > 75) {
    let n = 74;
    while (Buffer.byteLength(s.slice(0, n)) > 74) n--;
    out.push(s.slice(0, n));
    s = ' ' + s.slice(n);
  }
  out.push(s);
  return out.join('\r\n');
}

function allDay({ uid, date, summary, location, description, url, stamp }) {
  return [
    'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${ymd(date)}`, `DTEND;VALUE=DATE:${ymd(plusDay(date))}`,
    `SUMMARY:${esc(summary)}`, location && `LOCATION:${esc(location)}`,
    description && `DESCRIPTION:${esc(description)}`, url && `URL:${url}`,
    'TRANSP:TRANSPARENT', 'END:VEVENT',
  ].filter(Boolean);
}

export function raceEvents(r, stamp) {
  const e = r.next;
  if (!e || !e.date) return [];
  const page = `${SITE}/race/${r.slug}/`;
  const where = [e.venue, r.city, r.state, 'India'].filter(Boolean).join(', ');
  const lines = allDay({
    uid: `${r.slug}-${e.date}@runcal.link`, date: e.date, stamp, url: page,
    summary: r.name, location: where,
    description: [e.distances.join(', '), page].filter(Boolean).join('\n'),
  });
  if (e.registration_closes && e.registration_closes >= icsDay(stamp)) {
    lines.push(...allDay({
      uid: `${r.slug}-${e.date}-closes@runcal.link`, date: e.registration_closes, stamp, url: page,
      summary: `${r.name}: entries close`,
      description: `Last day to register for ${r.name}.\n${r.official_url || page}`,
    }));
  }
  return lines;
}

export function calendar(name, events) {
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RunCal//runcal.link//EN', 'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH', `X-WR-CALNAME:${esc(name)}`, 'X-WR-TIMEZONE:Asia/Kolkata',
    ...events, 'END:VCALENDAR',
  ].map(fold).join('\r\n') + '\r\n';
}

const icsDay = (stamp) => `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)}`;
export const icsStamp = (iso) => iso.replace(/[-:]/g, '').split('.')[0] + 'Z';
