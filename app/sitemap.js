import { races, cities, distances, months, states, cityDistances, slugify, SITE } from '@/lib/catalog';
import CLUBS from '@/data/clubs.json';
import { RUN_CITIES } from '@/lib/runs';

export const dynamic = 'force-static';

// Only a date that is true: Google stops reading lastmod on a site that stamps every page at every build.
export default function sitemap() {
  const pages = ['', 'races/', 'weekend/', 'tools/', 'pace/', 'predict/', 'timer/', 'race-morning/', 'runs/', 'finish/', 'checklist/', 'certified/', 'compare/', 'shakeout-runs/', 'about/', 'guide/', 'stravawrap2026/', 'routes/', 'submit/', 'extension/', 'embed/', 'privacy/', 'terms/',
    ...CLUBS.map((c) => `clubs/${c.slug}/`),
    ...RUN_CITIES.map((c) => `runs/${slugify(c)}/`),
    ...cities.map((c) => `city/${c.slug}/`),
    ...cityDistances.map((x) => `city/${x.city.slug}/${x.distance.slug}/`),
    ...states.map((x) => `state/${x.slug}/`),
    ...distances.filter((d) => d.count).map((d) => `distance/${d.slug}/`),
    ...months.map((m) => `month/${m.slug}/`)];
  return [
    ...pages.map((p) => ({ url: `${SITE}/${p}` })),
    ...races.map((r) => ({ url: `${SITE}/race/${r.slug}/`, lastModified: (r.next || r.last)?.verified_on || undefined })),
  ];
}
