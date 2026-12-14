// Site-wide facts for metadata, sitemaps and structured data.
// One canonical host, so runcal.link and the vercel.app aliases never compete.

import { races } from '@/lib/data';

export const SITE_URL = 'https://runcal.link';
export const SITE_NAME = 'RunCal';
export const DATE_CHECKED = '14 December 2026';

export const absolute = (path) => `${SITE_URL}${path}`;

export const slugify = (value) =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const DISTANCE_SLUG = {
  '42.2K': 'marathon',
  '21.1K': 'half-marathon',
  '10K': '10k',
  '5K': '5k',
  '25K': '25k',
  '35K': '35k',
  '50K': '50k',
};

const DISTANCE_NAME = {
  marathon: 'Marathon',
  'half-marathon': 'Half marathon',
  '10k': '10K',
  '5k': '5K',
  '25k': '25K',
  '35k': '35K',
  '50k': '50K',
};

export const distanceSlug = (label) => DISTANCE_SLUG[label] || slugify(label);

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);

export function citiesIndex() {
  const map = new Map();
  for (const race of races) {
    if (!map.has(race.city)) map.set(race.city, []);
    map.get(race.city).push(race);
  }
  return [...map.entries()]
    .map(([name, list]) => ({
      name,
      slug: slugify(name),
      races: list.slice().sort(byDate),
      count: list.length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

export function distancesIndex() {
  const map = new Map();
  for (const race of races) {
    for (const label of race.distances) {
      const slug = distanceSlug(label);
      if (!map.has(slug)) {
        map.set(slug, { slug, label, name: DISTANCE_NAME[slug] || label, races: [] });
      }
      const entry = map.get(slug);
      if (!entry.races.some((r) => r.slug === race.slug)) entry.races.push(race);
    }
  }
  return [...map.values()]
    .map((entry) => ({ ...entry, races: entry.races.slice().sort(byDate) }))
    .sort((a, b) => a.races[0].km[a.races[0].distances.indexOf(a.label)] - b.races[0].km[b.races[0].distances.indexOf(b.label)]);
}

export const cityBySlug = (slug) => citiesIndex().find((city) => city.slug === slug) || null;
export const distanceBySlug = (slug) => distancesIndex().find((entry) => entry.slug === slug) || null;
