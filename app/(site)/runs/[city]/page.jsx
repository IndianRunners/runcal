import Link from 'next/link';
import { notFound } from 'next/navigation';
import Runs from '@/components/runs/Runs';
import { RaceRow } from '@/components/calendar/Calendar';
import { upcoming, slugify, row, BUILD_DAY } from '@/lib/catalog';
import { RUN_CITIES } from '@/lib/runs';
import { crumbs, ld } from '@/lib/seo';
import { runRaces } from '../page';

const cityOf = (slug) => RUN_CITIES.find((c) => slugify(c) === slug) || null;

export const dynamicParams = false;
export function generateStaticParams() {
  return RUN_CITIES.map((c) => ({ city: slugify(c) }));
}

export async function generateMetadata({ params }) {
  const city = cityOf((await params).city);
  if (!city) return {};
  return {
    title: `Group runs in ${city}: open runs and shakeout runs to join`,
    description: `Open group runs in ${city}, hosted by runners. See the time, meeting point, distance and pace, join in one tap, or host your own and invite friends.`,
    alternates: { canonical: `/runs/${slugify(city)}/` },
  };
}

export default async function CityRuns({ params }) {
  const city = cityOf((await params).city);
  if (!city) notFound();
  const races = upcoming.filter((r) => r.city === city);
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], ['Runs', '/runs/'], [city, `/runs/${slugify(city)}/`]]))} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/runs/">Runs</Link><span>/</span><span>{city}</span></nav>
      <header className="page-head">
        <h1>Runs in {city}</h1>
        <p>Open group runs in {city}, hosted by runners. Join one, or host your own and invite friends.</p>
      </header>
      <Runs races={runRaces()} fixedCity={city} />
      {races.length > 0 && (
        <section className="card cal static" style={{ marginTop: 16 }}>
          <h2 className="month-head">Races in {city}</h2>
          <div className="list">{races.map((x) => <RaceRow key={x.slug} r={row(x)} buildDay={BUILD_DAY} showCity={false} />)}</div>
        </section>
      )}
      <nav className="browse" aria-label="Runs in other cities">
        <h2>Other cities</h2>
        <p>{RUN_CITIES.filter((c) => c !== city).map((c) => <Link key={c} href={`/runs/${slugify(c)}/`}>{c}</Link>)}</p>
      </nav>
    </main>
  );
}
