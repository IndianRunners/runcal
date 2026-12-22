import { races, cities, distances, months, slugify, SITE, BUILT_AT } from '@/lib/catalog';
import CLUBS from '@/data/clubs.json';
import { RUN_CITIES } from '@/lib/runs';

export const dynamic = 'force-static';

export default function sitemap() {
  const lastModified = BUILT_AT;
  return [
    { url: `${SITE}/`, lastModified, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE}/submit/`, lastModified, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE}/runs/`, lastModified, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE}/guide/`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE}/stravawrap2026/`, lastModified, changeFrequency: 'monthly', priority: 0.6 },
    { url: `${SITE}/about/`, lastModified, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${SITE}/checklist/`, lastModified, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${SITE}/shakeout-runs/`, lastModified, changeFrequency: 'weekly', priority: 0.7 },
    ...CLUBS.map((c) => ({ url: `${SITE}/clubs/${c.slug}/`, lastModified, changeFrequency: 'daily', priority: 0.7 })),
    ...RUN_CITIES.map((c) => ({ url: `${SITE}/runs/${slugify(c)}/`, lastModified, changeFrequency: 'daily', priority: 0.7 })),
    { url: `${SITE}/privacy/`, lastModified, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE}/terms/`, lastModified, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE}/extension/`, lastModified, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE}/embed/`, lastModified, changeFrequency: 'monthly', priority: 0.3 },
    ...races.map((r) => ({ url: `${SITE}/race/${r.slug}/`, lastModified, changeFrequency: 'weekly', priority: r.next ? 0.8 : 0.5 })),
    ...cities.map((c) => ({ url: `${SITE}/city/${c.slug}/`, lastModified, changeFrequency: 'weekly', priority: 0.7 })),
    ...distances.filter((d) => d.count).map((d) => ({ url: `${SITE}/distance/${d.slug}/`, lastModified, changeFrequency: 'weekly', priority: 0.7 })),
    ...months.map((m) => ({ url: `${SITE}/month/${m.slug}/`, lastModified, changeFrequency: 'weekly', priority: 0.6 })),
  ];
}
