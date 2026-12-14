import { races } from '@/lib/data';
import { absolute, citiesIndex, distancesIndex } from '@/lib/site';

export const dynamic = 'force-static';

export default function sitemap() {
  const lastModified = new Date();

  return [
    { url: absolute('/'), lastModified, changeFrequency: 'weekly', priority: 1 },
    ...races.map((race) => ({
      url: absolute(`/race/${race.slug}/`),
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    })),
    ...citiesIndex().map((city) => ({
      url: absolute(`/city/${city.slug}/`),
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.8,
    })),
    {
      url: absolute('/privacy/'),
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.2,
    },
    {
      url: absolute('/terms/'),
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.2,
    },
    ...distancesIndex().map((distance) => ({
      url: absolute(`/distance/${distance.slug}/`),
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.7,
    })),
  ];
}
