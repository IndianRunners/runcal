// A runner's own official result, from the link or the page they paste. Read in their browser; nothing is stored.
// Only MyRace India and Alpha Racing Solution let another site read a result. Anywhere else the page itself is pasted.
import { parseTime } from './finishcard.js';

const TIME = /^\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?$/, RANK = /^#?\d+(?:\s*\/\s*\d+)?$/;
const secs = (s) => parseTime((s || '').trim().replace(/\.\d+$/, ''));
const place = (s) => Number(/\d+/.exec(s || '')?.[0]) || null;
const NET = [/^(?:net|chip) time$/i, /^finish$/i, /^(?:finish(?:er)?|official|total|race) (?:time|timing)$/i], GUN = [/^gun time$/i, /^finish by gun time$/i];
const RANKS = { overall: /^overall(?: rank)?$/i, gender: /^gender(?: rank)?$/i, category: /^(?:ag|age group|age category|category)(?: rank)?$/i };
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

// "HALF MARATHON", "21 KM : 36 to 55", "10K" to the label RunCal uses.
export function distOf(s) {
  const n = Number(/^\s*(\d+(?:\.\d+)?)\s*k/i.exec(s || '')?.[1]);
  if (/^\s*half\b/i.test(s || '') || Math.floor(n) === 21) return '21.1K';
  if (/^\s*(?:full\b|marathon\b)/i.test(s || '') || Math.floor(n) === 42) return '42.2K';
  return n ? `${n}K` : '';
}

// What kind of link this is, or null when it is not one.
export function resultLink(s) {
  let u;
  try { u = new URL(s.trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^www\./, '');
  let path = u.pathname;
  try { path = decodeURIComponent(path); } catch { /* read as it stands */ }
  if (host === 'myraceindia.com') { const m = /^\/individuals\/([^/]+)\/(\d{4})\/.* - ([\w-]+)\/?$/.exec(path); if (m) return { from: 'myrace', event: m[1], bib: m[3] }; }
  if (host === 'alpharacingsolution.com' && /^\/event\/res\/[\w-]+\/?$/.test(path) && u.searchParams.get('bibno')) return { from: 'alpha', url: `https://${u.hostname}${u.pathname}${u.search}` };
  if (host === 'strava.com') { const m = /^\/activities\/(\d+)/.exec(path); if (m) return { from: 'strava', id: m[1] }; }
  // A Sports Timing Solutions link names its event.
  if (host === 'sportstimingsolutions.in') try { return { from: 'other', event: JSON.parse(atob(u.searchParams.get('q'))).e_name }; } catch { /* no event in it */ }
  return { from: 'other' };
}

// The value next to a label. Some pages put it above the label, some below: the first label shows which.
function near(lines, labels, value, all) {
  const first = lines.findIndex((l) => all.some((r) => r.test(l))), above = first > 0 && value.test(lines[first - 1]);
  for (const r of labels) for (let i = 0; i < lines.length; i++) if (r.test(lines[i])) { const v = lines[i + (above ? -1 : 1)]; if (value.test(v || '')) return v; }
  return null;
}

// The words of a results page. Whatever it does not say is null.
export function readResult(text) {
  const rows = text.split(/\r?\n/).map((l) => l.replace(/[ \u00a0]+/g, ' ').trim()).filter(Boolean);
  // "Net Time: 1:52:08" on one line reads as two.
  const lines = rows.flatMap((l) => { const m = /^([a-z ]+?)\s*[:\-\t ]\s*(#?\d[\d:./ ]*)$/i.exec(l); return m && [...NET, ...GUN, ...Object.values(RANKS)].some((r) => r.test(m[1])) ? [m[1], m[2]] : [l]; });
  const time = (labels) => secs(near(lines, labels, TIME, [...NET, ...GUN])), rank = (r) => place(near(lines, [r], RANK, Object.values(RANKS)));
  const gun = time(GUN), net = time(NET) || gun, dist = distOf(lines.find((l) => distOf(l) && !TIME.test(l)));
  const title = lines.find((l) => l.length < 90 && /[a-z]{3}.*\b20\d\d\b/i.test(l) && !/©|copyright/i.test(l) && !/^\d{1,2}\b/.test(l));
  const d = /\b(\d{1,2})(?:st|nd|rd|th)?[ -](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ ,-]+(?:20)?(\d\d)\b/i.exec(text);
  const splits = [];
  lines.forEach((l, i) => {
    const m = /^(\d+(?:\.\d+)?)\s*km?\b[\s:]*(\d{1,2}:\d{2}(?::\d{2})?)?/i.exec(l), t = secs(m && (m[2] || (/^[\d.]+\s*km?$/i.test(l) && TIME.test(lines[i + 1] || '') ? lines[i + 1] : '')));
    if (t && t < net && !(t <= splits.at(-1)?.time)) splits.push({ km: Number(m[1]), time: t });
  });
  return {
    event: title ? title.replace(/\s*\b20\d\d\b.*$/, '').trim() : '', dist, net, gun: gun !== net ? gun : null, splits: splits.slice(0, 8),
    bib: /(?:^|\n)\s*#(\w{1,8})\b|\bbib(?: ?(?:no\.?|number))?\s*[:#-]?\s*([a-z]?\d{1,7})\b| - (\d{2,7})\s*(?:\n|$)/i.exec(text)?.slice(1).find(Boolean) || '',
    date: d ? `20${d[3]}-${String(MON.indexOf(d[2].toLowerCase()) + 1).padStart(2, '0')}-${d[1].padStart(2, '0')}` : '',
    ranks: { overall: rank(RANKS.overall), gender: rank(RANKS.gender), category: rank(RANKS.category) },
  };
}

const MYRACE = 'https://admin.myraceindia.com/index.php/ControlApi';
// MyRace sends far more than a receipt needs, a phone field included: only these are kept.
export function myRaceResult(r, event) {
  const net = secs(r.Net_Time), gun = secs(r.Gun_Time);
  return {
    event: (r.Event_Name || '').replace(/\s*\b20\d\d\b/, '').trim(), name: (r.Name || '').trim(), bib: r.Bib || '', dist: distOf(r.Contest_Name) || distOf(r.Contest_Length), net: net || gun, gun: net && gun !== net ? gun : null,
    splits: [], ranks: { overall: place(r.OverallRank), gender: place(r.Gender_Rank), category: place(r.AG_Rank) }, by: 'MyRace India',
    date: /^20\d\d-\d\d-\d\d$/.test(event?.eventdate) ? event.eventdate : '', city: (event?.eventlocation || '').split(',')[0].trim(),
  };
}

// Throws when the site does not answer; null when it has no such result.
export async function fetchResult(link) {
  const get = async (url) => { const r = await fetch(url, { signal: AbortSignal.timeout(15000), referrerPolicy: 'no-referrer' }); if (!r.ok) throw new Error(String(r.status)); return r; };
  if (link.from === 'myrace') {
    const e = encodeURIComponent(link.event);
    const [rec, ev] = await Promise.all([get(`${MYRACE}/Record/Bib/${encodeURIComponent(link.bib)}/Event_Name/${e}`).then((r) => r.json()), get(`${MYRACE}/DateBasedEvents?Event_Name=${e}`).then((r) => r.json()).catch(() => null)]);
    const out = Array.isArray(rec) && rec[0] ? myRaceResult(rec[0], ev?.responseData?.data?.find((x) => x.eventname === link.event)) : null;
    return out?.net ? out : null;
  }
  const doc = new DOMParser().parseFromString(await (await get(link.url)).text(), 'text/html');
  doc.querySelectorAll('script, style, nav, footer').forEach((n) => n.remove());
  const out = readResult(doc.body.textContent);
  return out.net ? { ...out, name: doc.querySelector('.h5')?.textContent.replace(/\s+/g, ' ').trim() || '', by: 'Alpha Racing Solution' } : null;
}
