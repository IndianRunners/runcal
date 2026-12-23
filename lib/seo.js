// Structured data helpers. Only real fields: an unknown value is left out.
import { SITE, BUILD_DAY } from './catalog';
import { regState } from './dates';

export const ld = (obj) => ({ __html: JSON.stringify(obj).replace(/</g, '\\u003c') });

// Where entries stand, in schema.org terms. Unknown dates give no answer.
const AVAILABILITY = { open: 'InStock', closing: 'LimitedAvailability', opens: 'PreOrder', closed: 'SoldOut' };

export function eventLd(r) {
  const e = r.next;
  if (!e || !e.date) return null; // no start date, no Event markup
  const reg = AVAILABILITY[regState(e, BUILD_DAY).kind];
  return {
    '@type': 'SportsEvent',
    name: r.name,
    sport: { triathlon: 'Triathlon', duathlon: 'Duathlon' }[r.discipline] || 'Running',
    startDate: e.date,
    endDate: e.date,
    eventStatus: e.status === 'cancelled' ? 'https://schema.org/EventCancelled' : 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    location: {
      '@type': 'Place',
      name: e.venue || r.city,
      address: { '@type': 'PostalAddress', ...(e.venue ? { streetAddress: e.venue } : {}), addressLocality: r.city, addressRegion: r.state, addressCountry: 'IN' },
    },
    url: `${SITE}/race/${r.slug}/`,
    description: `${r.name} in ${r.city}, ${r.state}${e.distances.length ? `. Distances: ${e.distances.join(', ')}` : ''}.`,
    image: [`${SITE}/race/${r.slug}/card.png`],
    // Entries are taken on the organiser's site. No amount is stated here.
    ...(r.official_url ? { offers: {
      '@type': 'Offer', url: r.official_url,
      ...(reg ? { availability: `https://schema.org/${reg}` } : {}),
      ...(e.registration_opens ? { validFrom: e.registration_opens } : {}),
    } } : {}),
    ...(r.organiser ? { organizer: { '@type': 'Organization', name: r.organiser, ...(r.official_url ? { url: r.official_url } : {}) } } : {}),
  };
}

export function itemList(name, races) {
  const items = races.map((r, i) => ({ '@type': 'ListItem', position: i + 1, url: `${SITE}/race/${r.slug}/`, name: r.name }));
  return { '@context': 'https://schema.org', '@type': 'ItemList', name, numberOfItems: items.length, itemListElement: items };
}

export function crumbs(list) {
  return {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: list.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: `${SITE}${path}` })),
  };
}

export const siteLd = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'WebSite', '@id': `${SITE}/#site`, url: `${SITE}/`, name: 'RunCal', inLanguage: 'en-IN',
      description: 'Indian running race calendar with registration deadlines.' },
    { '@type': 'Organization', '@id': `${SITE}/#org`, name: 'RunCal', url: `${SITE}/`, logo: `${SITE}/icon.svg`,
      sameAs: ['https://github.com/IndianRunners/runcal'] },
  ],
};
