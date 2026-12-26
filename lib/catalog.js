// Server-side read model, built from data/generated/calendar.json at build time.
import data from '@/data/generated/calendar.json';
import { todayIST, byDate, monthKey, monthName, daysBetween } from './dates';
import { bucketsOf, BUCKETS, km } from './distance';
import flagship from '@/data/flagship.json';
import runCities from '@/data/run-cities.json';

const FLAGSHIP = new Set(flagship.slugs);
export const BUILT_AT = data.built_at;
export const BUILD_DAY = todayIST(Date.parse(data.built_at));
export const SITE = 'https://runcal.link';

export const slugify = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Shortest honest label: a World Athletics label outranks plain AIMS membership.
export function certLabel(list) {
  const wa = list.find((c) => c.body === 'World Athletics');
  if (wa) return wa.label ? `World Athletics ${wa.label}` : 'World Athletics';
  if (list.some((c) => c.body === 'AIMS')) return 'AIMS';
  return list[0]?.body || null;
}

function enrich(r) {
  const live = (e) => e.status !== 'completed' && e.status !== 'cancelled';
  const next = r.editions.find((e) => live(e) && (e.date === null || e.date >= BUILD_DAY)) || null;
  const past = r.editions.filter((e) => e.date !== null && (e.date < BUILD_DAY || e.status === 'completed'));
  const last = past[past.length - 1] || null;
  const certified = r.certified || [];
  // Flagship: hand-picked in data/flagship.json. Everything else is a local race.
  // A triathlon or duathlon is filtered by what it is, as well as by its run distances.
  const multi = r.discipline && r.discipline !== 'run' ? [r.discipline] : [];
  return { ...r, certified, flagship: FLAGSHIP.has(r.slug), cert: certLabel(certified), citySlug: slugify(r.city), next, last, buckets: next ? [...multi, ...bucketsOf(next.distances)] : [] };
}

// For now RunCal covers the big running cities and the flagship races runners
// travel for. Other races stay in the data and are simply not shown.
// races_also: cities whose races are shown too (Jaipur, Jammu, and Goa's two race cities).
const CITIES = new Set([...runCities.cities, ...runCities.races_also]);
export const covered = (r) => FLAGSHIP.has(r.slug) || CITIES.has(r.city);

export const races = data.races.filter(covered).map(enrich);
export const upcoming = races.filter((r) => r.next).sort((a, b) => byDate(a.next.date, b.next.date) || a.name.localeCompare(b.name));
export const undated = races.filter((r) => !r.next);
export const raceBySlug = (slug) => races.find((r) => r.slug === slug) || null;

export const cities = [...new Map(races.map((r) => [r.citySlug, { slug: r.citySlug, name: r.city, state: r.state }])).values()]
  .map((c) => ({ ...c, count: upcoming.filter((r) => r.citySlug === c.slug).length }))
  .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
export const cityBySlug = (slug) => cities.find((c) => c.slug === slug) || null;

// Multisport filters appear only once there is such a race to show.
const MULTI = [{ slug: 'triathlon', name: 'Triathlon', title: 'Triathlons' }, { slug: 'duathlon', name: 'Duathlon', title: 'Duathlons' }, { slug: 'aquathlon', name: 'Aquathlon', title: 'Aquathlons' }];
const counted = (b) => ({ ...b, count: upcoming.filter((r) => r.buckets.includes(b.slug)).length });
export const distances = [...BUCKETS.map(({ test, ...b }) => counted(b)), ...MULTI.map(counted).filter((b) => b.count > 0)];
// One page per calendar month that has a dated race: "january-2027".
export const months = [...new Map(upcoming.filter((r) => r.next.date).map((r) => [monthKey(r.next.date), null])).keys()]
  .map((key) => ({ key, name: monthName(key), slug: slugify(monthName(key)), count: upcoming.filter((r) => r.next.date && monthKey(r.next.date) === key).length }));
export const monthBySlug = (slug) => months.find((m) => m.slug === slug) || null;

export const distanceBySlug = (slug) => distances.find((d) => d.slug === slug) || null;

// A state page needs two cities, and a distance page in a city two races but not all of them:
// anything less would repeat the city page. Counted over every race, so a page does not vanish after race day.
export const states = [...Map.groupBy(races, (r) => r.state)].filter(([, list]) => new Set(list.map((r) => r.city)).size > 1)
  .map(([name, list]) => ({ slug: slugify(name), name, list })).sort((a, b) => a.name.localeCompare(b.name));
export const cityDistances = cities.flatMap((c) => {
  const here = races.filter((r) => r.citySlug === c.slug);
  return BUCKETS.map((d) => ({ city: c, distance: d, n: here.filter((r) => r.editions.some((e) => bucketsOf(e.distances).includes(d.slug))).length }))
    .filter((x) => x.n > 1 && x.n < here.length);
});

// Shorter races in the same state, two to eight weeks before a half marathon or longer.
const longest = (e) => Math.max(0, ...e.distances.map((d) => km(d) || 0));
export function before(r) {
  if (!r.next?.date || longest(r.next) < 21) return [];
  return upcoming.filter((x) => {
    const days = x.next.date ? daysBetween(x.next.date, r.next.date) : 0;
    return x.state === r.state && days >= 14 && days <= 56 && x.next.distances.some((d) => km(d) >= 5 && km(d) < longest(r.next));
  }).slice(-3);
}

// Compact rows for client components: only what the calendar list renders.
export const row = (r) => ({
  slug: r.slug, name: r.name, city: r.city, citySlug: r.citySlug, state: r.state, verified: r.verified,
  raceId: r.id, followers: r.followers, buckets: r.buckets, flagship: r.flagship, cert: r.cert, discipline: r.discipline || 'run',
  going: r.next.going || 0,
  date: r.next.date, date_status: r.next.date_status, status: r.next.status, distances: r.next.distances,
  registration_opens: r.next.registration_opens, registration_closes: r.next.registration_closes,
});

// The season the calendar is mostly about: the year most dated races fall in.
const perYear = upcoming.filter((r) => r.next.date).reduce((m, r) => m.set(r.next.date.slice(0, 4), (m.get(r.next.date.slice(0, 4)) || 0) + 1), new Map());
export const SEASON = [...perYear.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] || '';
