// One runner's published result, by event and bib, from the timing sites that do not let a browser read them.
// Plain JavaScript, so the site's own tests can run it. Only what a receipt shows is passed on: never a phone or an age.
const secs = (t) => { const p = String(t || '').trim().split(':').map(Number); return p.length > 1 && p.every(Number.isFinite) ? p.reduce((a, n) => a * 60 + n, 0) : null; };
const words = (html) => html.replace(/<!--[\s\S]*?-->|<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '\n').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
const MON = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');

export function mySamay(event, rows, bib) {
  const r = (Array.isArray(rows) ? rows : []).find((x) => String(x.bibNumber).toLowerCase() === bib.toLowerCase());
  const net = r && (r.chipTime || r.gunTime);
  if (!net || r.status !== 'Finished') return null;
  return {
    event: event.name || '', city: event.city || '', date: /^\d{4}-\d\d-\d\d/.exec(event.eventDate || '')?.[0] || '', by: 'MySamay',
    name: (r.fullName || '').replace(/\s+/g, ' ').trim(), bib: String(r.bibNumber), category: r.raceCategory || '', net, gun: r.gunTime && r.gunTime !== net ? r.gunTime : null,
    splits: (r.splits || []).map((s) => ({ km: parseFloat(s.distanceKm), time: s.cumulativeSeconds })).filter((s) => s.km && s.time),
    ranks: { overall: r.overallRank || null, gender: r.genderRank || null, category: null },
  };
}

export function timeKeeper(html, bib) {
  const l = words(html), after = (label) => l[l.findIndex((x) => label.test(x)) + 1];
  const place = (label) => { const i = l.findIndex((x) => label.test(x)); return i > 3 && l[i - 2] === 'of' ? Number(l[i - 4]) || null : null; };
  const done = l.findIndex((x) => /^finished time$/i.test(x)), net = done > 0 ? secs(l[done - 1]) : null;
  if (!net || after(/^bib$/i)?.toLowerCase() !== bib.toLowerCase()) return null;
  const d = /^([a-z]{3})[a-z]* (\d{1,2}), (20\d\d)$/i.exec(l[0]), splits = [];
  for (let i = done; i < l.length && !/^full course$/i.test(l[i]); i++) { const m = /^(\d+(?:\.\d+)?) ?km$/i.exec(l[i]), t = m && secs(l[i + 1]); if (t) splits.push({ km: Number(m[1]), time: t }); }
  return {
    event: d ? l[1] : '', city: '', date: d ? `${d[3]}-${String(MON.indexOf(d[1].toLowerCase()) + 1).padStart(2, '0')}-${d[2].padStart(2, '0')}` : '', by: 'Time Keeper',
    name: l[l.findIndex((x) => /^share & download/i.test(x)) - 1] || '', bib: after(/^bib$/i), category: /^race : (.+)$/i.exec(l.find((x) => /^race : /i.test(x)) || '')?.[1] || '', net, gun: null,
    splits, ranks: { overall: place(/^overall$/i), gender: place(/^gender$/i), category: place(/^category$/i) },
  };
}

// get(url, init) answers with a Response. Every address is built here from checked parts: nobody else's link is followed.
export async function lookUp(q, get) {
  const event = q.get('event') || '', bib = (q.get('bib') || '').trim();
  if (!/^[a-z0-9-]{1,10}$/i.test(bib)) return null;
  const read = async (url, init) => { const r = await get(url, init); if (!r.ok) throw new Error(`${r.status}`); return r; };
  if (q.get('site') === 'mysamay' && /^[\w-]{3,100}$/.test(event)) {
    const E = 'https://mysamay.in/events-srv', e = (await (await read(`${E}/events/${event}`)).json()).data;
    if (!/^[\w-]+$/.test(e?._id || '')) return null;
    const body = { eventId: e._id, category: null, gender: null, ageGroup: null, ageMin: null, ageMax: null, bibNumber: bib };
    return mySamay(e, (await (await read(`${E}/race/result/${e._id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })).json()).data, bib);
  }
  if (q.get('site') === 'timekeeper' && /^20\d\d$/.test(q.get('year') || '') && event.length > 2 && event.length < 120) {
    const T = 'https://timekeeper.co.in/web/result', post = (path, o) => read(`${T}/${path}`, { method: 'POST', headers: { 'x-requested-with': 'XMLHttpRequest' }, body: new URLSearchParams(o) });
    const e = (await (await post('get_event_list_by_year', { event_year: q.get('year') })).json()).find((x) => x.event_name === event);
    return e ? timeKeeper(await (await post('get_leaderboard_result', { event: e.event_id, bib, race: '', racecategory: '', participant_type: '', gender: '', pty: '' })).text(), bib) : null;
  }
  return null;
}
