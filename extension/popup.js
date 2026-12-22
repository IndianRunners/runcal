import { SITE, daysTo, races, paintBadge } from './races.js';

const $ = (id) => document.getElementById(id);
const el = (tag, text, more) => Object.assign(document.createElement(tag), { textContent: text, ...more });
const day = (iso) => new Date(iso).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const save = (o) => chrome.storage.local.set(o);

const all = await races();
if (!all) {
  $('count').append(el('span', 'Could not reach RunCal. Check your connection and open this again.'));
  document.querySelectorAll('label, ul').forEach((n) => n.remove());
} else {
  const next = all.filter((r) => daysTo(r.date) >= 0);
  let { mine = '', city = '' } = await chrome.storage.local.get(['mine', 'city']);
  const link = (r) => el('a', r.name, { href: `${SITE}/race/${r.slug}/`, target: '_blank' });

  const draw = () => {
    const race = next.find((r) => r.slug === mine);
    const d = race && daysTo(race.date);
    $('count').replaceChildren(...(race
      ? [el('b', d === 0 ? 'Race day' : `${d} day${d === 1 ? '' : 's'}`), link(race), el('br'), el('span', `${day(race.date)}, ${race.city}${race.provisional ? ' (provisional date)' : ''}`)]
      : [el('span', 'Pick your race and its countdown stays on your toolbar.')]));
    const rows = next.filter((r) => !city || r.city === city).slice(0, 5);
    $('list').replaceChildren(...(rows.length ? rows : [null]).map((r) => {
      const li = el('li', '');
      if (r) { const a = link(r); a.append(el('small', [day(r.date), !city && r.city, r.distances.join(', ')].filter(Boolean).join(' · '))); li.append(a); } else li.append(el('p', 'No dated races here yet.'));
      return li;
    }));
  };
  $('mine').append(new Option('None yet', ''), ...next.map((r) => new Option(r.name, r.slug)));
  $('city').append(new Option('All cities', ''), ...[...new Set(next.map((r) => r.city))].sort().map((c) => new Option(c, c)));
  if (!next.some((r) => r.city === city)) city = '';
  $('mine').value = next.some((r) => r.slug === mine) ? mine : ''; $('city').value = city;
  $('mine').onchange = async (e) => { mine = e.target.value; draw(); await save({ mine }); paintBadge(); };
  $('city').onchange = (e) => { city = e.target.value; draw(); save({ city }); };
  draw();
}
document.querySelectorAll('nav a').forEach((a) => { a.target = '_blank'; });
