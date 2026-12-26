import Link from 'next/link';
import { notFound } from 'next/navigation';
import Calendar from '@/components/calendar/Calendar';
import { cities, cityBySlug, upcoming, races, distances, states, cityDistances, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, crumbs, ld } from '@/lib/seo';

export const dynamicParams = false;
export const generateStaticParams = () => cities.map((c) => ({ city: c.slug }));

export async function generateMetadata({ params }) {
  const c = cityBySlug((await params).city);
  if (!c) return {};
  return {
    title: `Running races in ${c.name}: marathons, halfs and 10Ks`,
    description: `${c.count} upcoming running races in ${c.name}, ${c.state}, with dates, distances and the day registration closes.`,
    alternates: { canonical: `/city/${c.slug}/` },
  };
}

export default async function CityPage({ params }) {
  const c = cityBySlug((await params).city);
  if (!c) notFound();
  const rows = upcoming.filter((r) => r.citySlug === c.slug).map(row);
  const past = races.filter((r) => r.citySlug === c.slug && !r.next);
  const own = cityDistances.filter((x) => x.city.slug === c.slug);
  const state = states.find((s) => s.name === c.state);
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList(`Running races in ${c.name}`, upcoming.filter((r) => r.citySlug === c.slug)))} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], [c.name, `/city/${c.slug}/`]]))} />
      <nav className="crumbs"><Link href="/">Calendar</Link><span>/</span><span>{c.state}</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>Running races in {c.name}</h1>
        <p>{rows.length ? `${rows.length} upcoming ${rows.length === 1 ? 'race' : 'races'}, with cut-offs and registration dates.` : 'No upcoming race has a confirmed date yet.'}</p>
      </header>
      <Calendar rows={rows} cities={cities} distances={distances} buildDay={BUILD_DAY} lockCity={c.slug} />
      {past.length > 0 && (
        <section className="rail-card" style={{ marginTop: 16 }}>
          <header className="rail-head"><h2>Date not announced</h2></header>
          <ul className="plain">{past.map((r) => <li key={r.slug}><Link href={`/race/${r.slug}/`}>{r.name}</Link></li>)}</ul>
        </section>
      )}
      {(own.length > 0 || state) && (
        <nav className="browse more" aria-label="More races">
          <p>
            {own.map((x) => <Link key={x.distance.slug} href={`/city/${c.slug}/${x.distance.slug}/`}>{x.distance.title} in {c.name}</Link>)}
            {state && <Link href={`/state/${state.slug}/`}>All races in {c.state}</Link>}
          </p>
        </nav>
      )}
    </main>
  );
}
