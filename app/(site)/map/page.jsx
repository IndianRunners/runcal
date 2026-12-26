import Link from 'next/link';
import RaceMap from '@/components/map/RaceMap';
import COORDS from '@/data/cities.json';
import { upcoming, cities } from '@/lib/catalog';
import { crumbs, ld } from '@/lib/seo';

// Only cities the gazetteer could place; the rest are on the calendar.
const placed = cities.filter((c) => COORDS[c.name]).map((c) => ({
  slug: c.slug, name: c.name, lat: COORDS[c.name].lat, lon: COORDS[c.name].lon,
  races: upcoming.filter((r) => r.citySlug === c.slug).map((r) => ({ slug: r.slug, name: r.name, date: r.next.date })),
})).filter((c) => c.races.length);

export const metadata = {
  title: '3D map of running races in India, city by city',
  description: `Marathons and running races in ${placed.length} Indian cities on a 3D map. Turn it, tap a city for its races, or play the season month by month.`,
  alternates: { canonical: '/map/' },
};

export default function MapPage() {
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['All races', '/races/'], ['Race map', '/map/']]))} />
      <header className="page-head">
        <h1>Race map</h1>
        <p>A taller pillar means more races. Turn it, tap a city, or <Link href="/races/" style={{ textDecoration: 'underline' }}>see the calendar</Link>.</p>
      </header>
      <RaceMap cities={placed} />
    </main>
  );
}
