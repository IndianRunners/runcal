// A runner's contact as a vCard, the file every phone's contacts app reads. Built and kept on the device.

// "98220 12345" is an Indian number; anything else needs its country code. Null when it is not a number.
export function cleanPhone(v) {
  const s = String(v || '').trim(), d = s.replace(/\D/g, '');
  if (!/^\+?[\d\s().-]+$/.test(s)) return null;
  if (s.startsWith('+')) return d.length >= 8 && d.length <= 15 ? `+${d}` : null;
  if (/^0?[6-9]\d{9}$/.test(d)) return `+91${d.slice(-10)}`;
  return /^91[6-9]\d{9}$/.test(d) ? `+${d}` : null;
}
export function cleanInsta(v) {
  const h = String(v || '').trim().replace(/^(https?:\/\/)?(www\.)?instagram\.com\//i, '').replace(/^@/, '').replace(/[/?#].*$/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(h) ? h : null;
}
// The number in a profile link, or the short link the Strava app shares.
export function cleanStrava(v) {
  const s = String(v || '').trim(), id = s.match(/^(?:(?:https?:\/\/)?(?:www\.)?strava\.com\/athletes\/)?(\d{1,15})(?:[/?#].*)?$/i);
  if (id) return `strava.com/athletes/${id[1]}`;
  const short = s.match(/^(?:https?:\/\/)?(strava\.app\.link\/[A-Za-z0-9]{4,30})$/i);
  return short ? short[1] : null;
}

const safe = (v) => String(v).replace(/[\r\n]+/g, ' ').replace(/[\\;,]/g, (c) => `\\${c}`);
// c: { name, phone, insta, strava, met }, already cleaned; what is missing is left out. The handles are in the
// note too: some phones keep only the first link of a scanned contact.
export function vcard({ name, phone, insta, strava, met }) {
  const who = name.trim().slice(0, 40), cut = who.lastIndexOf(' ');
  const [given, family] = cut > 0 ? [who.slice(0, cut), who.slice(cut + 1)] : [who, ''];
  const note = [met && `Met at ${met}`, insta && `Instagram @${insta}`, strava && `Strava ${strava}`].filter(Boolean).join('. ');
  return ['BEGIN:VCARD', 'VERSION:3.0', `N:${safe(family)};${safe(given)};;;`, `FN:${safe(who)}`, phone && `TEL;TYPE=CELL:${phone}`,
    insta && `URL:https://instagram.com/${insta}`, strava && `URL:https://${strava}`, note && `NOTE:${safe(note)}`, 'END:VCARD'].filter(Boolean).join('\r\n') + '\r\n';
}

// A scanned code back into a person. Anyone can make a code, so each part is cleaned again and the rest is dropped.
export function readCard(text) {
  const lines = String(text).replace(/\r?\n[ \t]/g, '').split(/\r?\n/);
  if (lines[0].trim().toUpperCase() !== 'BEGIN:VCARD') return null;
  const all = (k) => lines.map((l) => l.match(new RegExp(`^(?:item\\d+\\.)?${k}(?:;[^:]*)?:(.*)$`, 'i'))?.[1].replace(/\\([\\;,nN])/g, (_, c) => (/n/i.test(c) ? ' ' : c)).trim()).filter(Boolean);
  const first = (list, clean) => list.map(clean).find(Boolean) || null;
  const p = {
    name: (all('FN')[0] || '').slice(0, 40), phone: first(all('TEL'), cleanPhone), strava: first(all('URL'), cleanStrava),
    insta: first(all('URL').filter((u) => /^(https?:\/\/)?(www\.)?instagram\.com\//i.test(u)), cleanInsta),
    met: (all('NOTE')[0]?.match(/^Met at (.+?)(?:\. (?:Instagram @|Strava ).*)?$/)?.[1] || '').slice(0, 80),
  };
  return p.name && (p.phone || p.strava || p.insta) ? p : null;
}
// Newest first. The same runner again takes the new details and keeps what the new code leaves out.
export function addPerson(people, p, now = Date.now()) {
  const same = (q) => ['strava', 'insta', 'phone'].some((k) => p[k] && p[k] === q[k]), old = people.find(same);
  const fresh = Object.fromEntries(Object.entries(p).filter(([, v]) => v));
  return [{ ...old, ...fresh, at: now }, ...people.filter((q) => !same(q))];
}

// An NFC tag holds the whole contact, which Android saves with no signal, then a link: iPhones act on links only.
export function tagRecords({ name, phone, insta, strava }) {
  return [
    { recordType: 'mime', mediaType: 'text/vcard', data: new TextEncoder().encode(vcard({ name, phone, insta, strava })) },
    { recordType: 'url', data: strava ? `https://${strava}` : insta ? `https://instagram.com/${insta}` : `tel:${phone}` },
  ];
}

// Where they are meeting, when the calendar leaves no doubt: the one race today or yesterday, or the one in their city.
export function racesNow(races, today, city) {
  const y = new Date(Date.parse(today) - 864e5).toISOString().slice(0, 10);
  const near = [today, y].map((d) => races.filter((r) => r.date === d)).find((l) => l.length) || [];
  return (near.length === 1 ? near[0] : near.filter((r) => r.city === city).length === 1 ? near.find((r) => r.city === city) : null)?.name || '';
}
