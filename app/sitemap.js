import { races, cities, distances, months, states, cityDistances, slugify, SITE } from '@/lib/catalog';
import CLUBS from '@/data/clubs.json';
import seed from '@/data/races.json';
import { RUN_CITIES } from '@/lib/runs';

export const dynamic = 'force-static';

// Only a date that is true: Google stops reading lastmod on a site that stamps every page at every build.
// The race file carries one date for all its races, whenever each was added: that one says nothing about a page.
const checked = (e) => (e?.verified_on && e.verified_on !== seed.verified_on ? e.verified_on : undefined);

export default function sitemap() {
  const pages = ['', 'races/', 'weekend/', 'tools/', 'runs/', 'finish/', 'checklist/', 'certified/', 'compare/', 'shakeout-runs/', 'about/', 'guide/', 'stravawrap2026/', 'routes/', 'submit/', 'extension/', 'embed/', 'privacy/', 'terms/',
    ...CLUBS.map((c) => `clubs/${c.slug}/`),
    ...RUN_CITIES.map((c) => `runs/${slugify(c)}/`),
    ...cities.map((c) => `city/${c.slug}/`),
    ...cityDistances.map((x) => `city/${x.city.slug}/${x.distance.slug}/`),
    ...states.map((x) => `state/${x.slug}/`),
    ...distances.filter((d) => d.count).map((d) => `distance/${d.slug}/`),
    ...months.map((m) => `month/${m.slug}/`)];
  return [
    ...pages.map((p) => ({ url: `${SITE}/${p}` })),
    ...races.map((r) => ({ url: `${SITE}/race/${r.slug}/`, lastModified: checked(r.next || r.last) })),
  ];
}
