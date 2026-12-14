// Server-side read model, built from data/generated/calendar.json at build time.
import data from '@/data/generated/calendar.json';
import { todayIST, byDate } from './dates';
import { bucketsOf, BUCKETS } from './distance';

export const BUILT_AT = data.built_at;
export const BUILD_DAY = todayIST(Date.parse(data.built_at));
export const SITE = 'https://runcal.link';

export const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function enrich(r) {
  const live = (e) => e.status !== 'completed' && e.status !== 'cancelled';
  const next = r.editions.find((e) => live(e) && (e.date === null || e.date >= BUILD_DAY)) || null;
  const past = r.editions.filter((e) => e.date !== null && (e.date < BUILD_DAY || e.status === 'completed'));
  const last = past[past.length - 1] || null;
  return { ...r, citySlug: slugify(r.city), next, last, buckets: next ? bucketsOf(next.distances) : [] };
}

export const races = data.races.map(enrich);
export const upcoming = races.filter((r) => r.next).sort((a, b) => byDate(a.next.date, b.next.date) || a.name.localeCompare(b.name));
export const undated = races.filter((r) => !r.next);
export const raceBySlug = (slug) => races.find((r) => r.slug === slug) || null;

export const cities = [...new Map(races.map((r) => [r.citySlug, { slug: r.citySlug, name: r.city, state: r.state }])).values()]
  .map((c) => ({ ...c, count: upcoming.filter((r) => r.citySlug === c.slug).length }))
  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
export const cityBySlug = (slug) => cities.find((c) => c.slug === slug) || null;

export const distances = BUCKETS.map(({ test, ...b }) => ({ ...b, count: upcoming.filter((r) => r.buckets.includes(b.slug)).length }));
export const distanceBySlug = (slug) => distances.find((d) => d.slug === slug) || null;

// Compact rows for client components: only what the calendar list renders.
export const row = (r) => ({
  slug: r.slug, name: r.name, city: r.city, citySlug: r.citySlug, state: r.state, verified: r.verified,
  raceId: r.id, followers: r.followers, buckets: r.buckets,
  date: r.next.date, date_status: r.next.date_status, status: r.next.status, distances: r.next.distances, entry_price: r.next.entry_price,
  registration_opens: r.next.registration_opens, registration_closes: r.next.registration_closes,
});

export const resultsArchive = races
  .flatMap((r) => r.editions.filter((e) => e.date !== null && (e.date < BUILD_DAY || e.status === 'completed')).map((e) => ({ race: r, ed: e })))
  .sort((a, b) => b.ed.date.localeCompare(a.ed.date));
