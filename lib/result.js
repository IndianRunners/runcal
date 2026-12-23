// A runner's own official result, from the link or the page they paste. Read in their browser; nothing is stored.
// MyRace India and Alpha Racing Solution let a browser read a result; MySamay and Time Keeper are read through the
// `result` function. The rest keep theirs to their own page, so the runner's own open page is read instead.
import { istDay } from './dates.js';
import { parseTime } from './finishcard.js';

const TIME = /^\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?$/, RANK = /^#?\d+(?:st|nd|rd|th)?(?:\s*(?:\/|of)\s*\d+)?$/i;
const secs = (s) => parseTime((s || '').trim().replace(/\.\d+$/, ''));
const place = (s) => Number(/\d+/.exec(s || '')?.[0]) || null;
const NET = [/^(?:net|chip) time$/i, /^finish$/i, /^(?:finish(?:er)?|official|total|race) (?:time|timing)$/i], GUN = [/^gun (?:finish )?time$/i, /^finish by gun time$/i];
const RANKS = { overall: /^overall(?: rank)?$/i, gender: /^gender(?: rank)?$/i, category: /^(?:ag|age group|age category|category)(?: rank)?$/i };
const US = /^(?:[a-z]+day,? )?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]* (\d{1,2}),? 20(\d\d)\b/i;
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

// "HALF MARATHON", "21 KM : 36 to 55", "10K" to the label RunCal uses.
export function distOf(s) {
  const n = Number(/^\s*(\d+(?:\.\d+)?)\s*k/i.exec(s || '')?.[1]);
  if (/^\s*half\b/i.test(s || '') || Math.floor(n) === 21) return '21.1K';
  if (/^\s*(?:full\b|marathon\b)/i.test(s || '') || Math.floor(n) === 42) return '42.2K';
  return n ? `${n}K` : '';
}

// The distance anywhere in a category's name: "OPEN 10K", "MARATHON ELITES".
export const distIn = (s) => distOf(/\d+(?:\.\d+)?\s*k.*|half.*|full.*|marathon.*/i.exec(s || '')?.[0]);

// A mat sometimes misreads: a split earlier than the one before it is left out.
export const forward = (splits, net) => splits.reduce((a, s) => (s.time < net && s.time > (a.at(-1)?.time || 0) ? [...a, s] : a), []).slice(0, 12);

// What kind of link this is, or null when it is not one. bib: false when the link is a whole race's and the bib is still needed.
export function resultLink(s) {
  let u;
  try { u = new URL(s.trim()); } catch { return null; }
  if (!/^https?:$/.test(u.protocol)) return null;
  const host = u.hostname.replace(/^www\./, '');
  let path = u.pathname;
  try { path = decodeURIComponent(path); } catch { /* read as it stands */ }
  if (host === 'myraceindia.com') { const m = /^\/individuals\/([^/]+)\/(\d{4})\/.* - ([\w-]+)\/?$/.exec(path); if (m) return { from: 'myrace', event: m[1], bib: m[3] }; }
  if (host === 'alpharacingsolution.com' && /^\/event\/res\/[\w-]+\/?$/.test(path) && u.searchParams.get('bibno')) return { from: 'alpha', url: `https://${u.hostname}${u.pathname}${u.search}` };
  if (host === 'alpharacingsolution.com') { const m = /^\/result\/display\/(\d+)\/?$/.exec(path); if (m) return { from: 'alpha', list: `https://${u.hostname}/result/display/${m[1]}`, bib: false }; }
  if (host === 'mysamay.in') { const m = /^\/(?:race\/results\/([\w-]+)|e\/([\w-]+)\/results)\/?$/.exec(path); if (m) return { from: 'mysamay', event: m[1] || m[2], bib: false }; }
  if (host === 'timekeeper.co.in') { const m = /^\/web\/result\/search_result\/(20\d\d)\/([^/]+)\/?$/.exec(path); if (m) return { from: 'timekeeper', year: m[1], event: m[2], bib: false }; }
  if (host === 'strava.com') { const m = /^\/activities\/(\d+)/.exec(path); if (m) return { from: 'strava', id: m[1] }; }
  // A Sports Timing Solutions link names its event.
  if (host === 'sportstimingsolutions.in') try { return { from: 'other', event: JSON.parse(atob(u.searchParams.get('q'))).e_name }; } catch { /* no event in it */ }
  return { from: 'other' };
}

// The value next to a label. Some pages put it above the label, some below: the first label shows which.
function near(lines, labels, value, all) {
  const first = lines.findIndex((l) => all.some((r) => r.test(l)));
  // A time above the first label can be the last split's own: "20 KM, 1:48:00, Finish, 1:53:11".
  const above = first > 0 && value.test(lines[first - 1]) && !(/^[\d.]+\s*km?$/i.test(lines[first - 2] || '') && value.test(lines[first + 1] || ''));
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
  const title = lines.find((l) => l.length < 90 && /[a-z]{3}.*\b20\d\d\b/i.test(l) && !/©|copyright/i.test(l) && !/^\d{1,2}\b/.test(l) && !US.test(l));
  const d = /\b(\d{1,2})(?:st|nd|rd|th)?[ -](jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[ ,-]+(?:20)?(\d\d)\b/i.exec(text);
  const us = US.exec(lines.find((l) => US.test(l)) || ''), ymd = (y, mon, day) => `20${y}-${String(MON.indexOf(mon.toLowerCase()) + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
  const chip = /gun time\s+chip time/i.test(text), splits = []; // a table with both: the second column is the runner's own
  lines.forEach((l, i) => {
    const m = /^(\d+(?:\.\d+)?)\s*km?\b[\s:]*(\d{1,2}:\d{2}(?::\d{2})?)?/i.exec(l), t = secs(m && ((chip && /(?:\s\d[\d:.]+){2}/.test(l) ? l.split(/\s+/).filter((w) => TIME.test(w))[1] : m[2]) || (/^[\d.]+\s*km?$/i.test(l) && TIME.test(lines[i + 1] || '') ? lines[i + 1] : '')));
    if (t && t < net && !(t <= splits.at(-1)?.time)) splits.push({ km: Number(m[1]), time: t });
  });
  return {
    event: title ? title.replace(/\s*\b20\d\d\b.*$/, '').trim() : '', dist, net, gun: gun !== net ? gun : null, splits: splits.slice(0, 8),
    bib: /(?:^|\n)\s*#(\w{1,8})\b|\bbib(?: ?(?:no\.?|number))?\s*[:#-]?\s*([a-z]?\d{1,7})\b| - (\d{2,7})\s*(?:\n|$)/i.exec(text)?.slice(1).find(Boolean) || '',
    date: d ? ymd(d[3], d[2], d[1]) : us ? ymd(us[3], us[1], us[2]) : '',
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
  if (link.from === 'mysamay' || link.from === 'timekeeper') {
    const { result } = await (await get(`/result/?${new URLSearchParams({ site: link.from, event: link.event, year: link.year || '', bib: link.bib })}`)).json();
    return result && { ...result, event: result.event.replace(/\s+(?:20)?\d\d$/, ''), dist: distIn(result.category), splits: forward(result.splits, result.net) };
  }
  // A whole race's page names the address its results open at.
  if (link.list) {
    const id = /\/event\/res\/([\w-]{36})\//.exec(await (await get(link.list)).text())?.[1];
    if (!id) return null;
    link = { url: `${new URL(link.list).origin}/event/res/${id}/?bibno=${encodeURIComponent(link.bib)}` };
  }
  const doc = new DOMParser().parseFromString(await (await get(link.url)).text(), 'text/html');
  doc.querySelectorAll('script, style, nav, footer').forEach((n) => n.remove());
  const out = readResult(doc.body.textContent);
  return out.net ? { ...out, name: doc.querySelector('.h5')?.textContent.replace(/\s+/g, ' ').trim() || '', by: 'Alpha Racing Solution' } : null;
}

// One of the runner's own synced runs. race: the name of the race it was, when RunCal knows; a run is never guessed to be one.
export function runResult(a, race) {
  const all = Array.isArray(a.splits) ? a.splits : [], full = all.filter((s) => s.distance > 950), step = full.length > 12 ? 5 : 1;
  let time = 0;
  const kms = full.map((s, i) => ({ km: i + 1, time: (time += s.moving_time) })), splits = kms.filter((s) => s.km % step === 0);
  // Heart rate only when every split has it, each for as long as it lasted.
  const beats = all.length && all.every((s) => s.average_heartrate > 0 && s.moving_time > 0) ? all.reduce((n, s) => n + s.average_heartrate * s.moving_time, 0) / all.reduce((n, s) => n + s.moving_time, 0) : 0;
  return {
    event: race || a.name || 'Run', plain: !race, date: istDay(a.started_at), dist: a.distance_m ? `${Number((a.distance_m / 1000).toFixed(2))}K` : '',
    at: new Date(a.started_at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }), elev: Math.round(a.elevation_m) || null,
    net: a.moving_time_s, splits: forward(splits, a.moving_time_s), kms, hr: Math.round(beats) || null, synced: { coros: 'COROS', garmin: 'Garmin' }[a.source] || 'Strava',
  };
}
