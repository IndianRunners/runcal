import { races, cities, distances, months, SITE, BUILT_AT } from '@/lib/catalog';

export const dynamic = 'force-static';

export default function sitemap() {
  const lastModified = BUILT_AT;
  return [
    { url: `${SITE}/`, lastModified, changeFrequency: 'daily', priority: 1 },
    { url: `${SITE}/results/`, lastModified, changeFrequency: 'weekly', priority: 0.5 },
    { url: `${SITE}/submit/`, lastModified, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${SITE}/runs/`, lastModified, changeFrequency: 'daily', priority: 0.8 },
    { url: `${SITE}/privacy/`, lastModified, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE}/terms/`, lastModified, changeFrequency: 'yearly', priority: 0.2 },
    { url: `${SITE}/embed/`, lastModified, changeFrequency: 'monthly', priority: 0.3 },
    ...races.map((r) => ({ url: `${SITE}/race/${r.slug}/`, lastModified, changeFrequency: 'weekly', priority: r.next ? 0.8 : 0.5 })),
    ...cities.map((c) => ({ url: `${SITE}/city/${c.slug}/`, lastModified, changeFrequency: 'weekly', priority: 0.7 })),
    ...distances.filter((d) => d.count).map((d) => ({ url: `${SITE}/distance/${d.slug}/`, lastModified, changeFrequency: 'weekly', priority: 0.7 })),
    ...months.map((m) => ({ url: `${SITE}/month/${m.slug}/`, lastModified, changeFrequency: 'weekly', priority: 0.6 })),
  ];
}
