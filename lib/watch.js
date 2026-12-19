// What the race watch reads from an organiser's page or a timing company's
// home page. Only finds things for a person to check; it never edits a race.

const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const ORD = '(?:st|nd|rd|th)?';

// The words of a page, without its markup, scripts or styles.
export const plainText = (html) => html
  .replace(/<(script|style|noscript)[\s\S]*?<\/\1>/gi, ' ')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;|&#160;/gi, ' ').replace(/&amp;/gi, '&')
  .replace(/\s+/g, ' ');

// Dates written out with a month name ("21 March 2027", "Mar 21st, 2027"),
// from tomorrow up to 18 months on, as yyyy-mm-dd, earliest first.
export function futureDates(text, today) {
  const found = new Set();
  const add = (y, m, d) => {
    const iso = `${y}-${String(MON.indexOf(m.slice(0, 3).toLowerCase()) + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (new Date(`${iso}T00:00:00Z`).toISOString().slice(0, 10) !== iso) return; // 31 Feb and the like
    const last = new Date(Date.parse(today) + 548 * 864e5).toISOString().slice(0, 10);
    if (iso > today && iso <= last) found.add(iso);
  };
  for (const x of text.matchAll(new RegExp(`\\b(\\d{1,2})${ORD}\\s+(?:of\\s+)?${MONTH},?\\s+(20\\d\\d)\\b`, 'gi'))) add(x[3], x[2], x[1]);
  for (const x of text.matchAll(new RegExp(`\\b${MONTH}\\s+(\\d{1,2})${ORD},?\\s+(20\\d\\d)\\b`, 'gi'))) add(x[3], x[1], x[2]);
  return [...found].sort();
}

// "Registrations are now open", "entries open", "registration is live".
export const entriesOpen = (text) =>
  /\b(?:registrations?|entries)\s+(?:is\s+|are\s+)?(?:now\s+)?(?:open|live)\b(?!\s+(?:on|from|soon))/i.test(text);

// Recent events on the Sports Timing Solutions home page: each results link
// carries base64 JSON with the event's name.
export function stsEvents(html) {
  const seen = new Map();
  for (const [, q] of html.matchAll(/results\?q=([A-Za-z0-9+/=%]+)/g)) {
    try {
      const { e_name: name } = JSON.parse(Buffer.from(decodeURIComponent(q), 'base64').toString('utf8'));
      if (name && !seen.has(name)) seen.set(name, `https://sportstimingsolutions.in/results?q=${q}`);
    } catch { /* not an event link */ }
  }
  return [...seen].map(([name, url]) => ({ name, url }));
}

// Same race, sponsor and year aside? "Bajaj Pune Marathon 2026" is
// "Bajaj Pune Marathon".
const key = (s) => s.toLowerCase().replace(/\b20\d\d\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
export const sameRace = (event, race) => {
  const a = key(event), b = key(race);
  return a === b || (b.length > 8 && a.includes(b)) || (a.length > 8 && b.includes(a));
};
