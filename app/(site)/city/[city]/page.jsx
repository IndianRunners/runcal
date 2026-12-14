import Link from 'next/link';
import { notFound } from 'next/navigation';
import Calendar, { Deadlines } from '@/components/Calendar';
import { cities, cityBySlug, upcoming, races, distances, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, crumbs, ld } from '@/lib/seo';

export const dynamicParams = false;
export const generateStaticParams = () => cities.map((c) => ({ city: c.slug }));

export async function generateMetadata({ params }) {
  const c = cityBySlug((await params).city);
  if (!c) return {};
  return {
    title: `Running races in ${c.name}: marathons, halfs and 10Ks`,
    description: `${c.count} upcoming running races in ${c.name}, ${c.state}, with dates, entry fees and the day registration closes.`,
    alternates: { canonical: `/city/${c.slug}/` },
  };
}

export default async function CityPage({ params }) {
  const c = cityBySlug((await params).city);
  if (!c) notFound();
  const rows = upcoming.filter((r) => r.citySlug === c.slug).map(row);
  const past = races.filter((r) => r.citySlug === c.slug && !r.next);
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList(`Running races in ${c.name}`, upcoming.filter((r) => r.citySlug === c.slug)))} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], [c.name, `/city/${c.slug}/`]]))} />
      <nav className="crumbs"><Link href="/">Calendar</Link><span>/</span><span>{c.state}</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>Running races in {c.name}</h1>
        <p>{rows.length ? `${rows.length} upcoming ${rows.length === 1 ? 'race' : 'races'}, with fees, cut-offs and registration deadlines.` : 'No upcoming race has a confirmed date yet.'}</p>
      </header>
      <div className="race">
        <Calendar rows={rows} cities={cities} distances={distances} buildDay={BUILD_DAY} lockCity={c.slug} />
        <aside className="side">
          <Deadlines rows={rows} buildDay={BUILD_DAY} title={`Deadlines in ${c.name}`} />
          {past.length > 0 && (
            <section className="rail-card">
              <header className="rail-head"><h2>Date not announced</h2></header>
              <ul className="plain">{past.map((r) => <li key={r.slug}><Link href={`/race/${r.slug}/`}>{r.name}</Link></li>)}</ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
