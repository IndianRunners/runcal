import Link from 'next/link';
import { notFound } from 'next/navigation';
import Calendar from '@/components/calendar/Calendar';
import { cities, distances, states, upcoming, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, crumbs, ld } from '@/lib/seo';

export const dynamicParams = false;
export const generateStaticParams = () => states.map((s) => ({ state: s.slug }));
const find = async (params) => { const { state } = await params; return states.find((s) => s.slug === state); };

export async function generateMetadata({ params }) {
  const s = await find(params);
  if (!s) return {};
  const names = [...new Set(s.list.map((r) => r.city))];
  return {
    title: `Marathons and running races in ${s.name}`,
    description: `Upcoming marathons, half marathons and 10Ks in ${s.name}: ${names.slice(0, 4).join(', ')}. Dates, distances and the day registration closes.`,
    alternates: { canonical: `/state/${s.slug}/` },
  };
}

export default async function StatePage({ params }) {
  const s = await find(params);
  if (!s) notFound();
  const list = upcoming.filter((r) => r.state === s.name);
  const undated = s.list.filter((r) => !r.next);
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList(`Running races in ${s.name}`, list))} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], [s.name, `/state/${s.slug}/`]]))} />
      <nav className="crumbs"><Link href="/">Calendar</Link><span>/</span><span>State</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>Running races in {s.name}</h1>
        <p>{list.length ? `${list.length} upcoming, sorted by date.` : 'No upcoming race has a confirmed date yet.'} By city: {cities.filter((c) => c.state === s.name).map((c, i) => <span key={c.slug}>{i ? ', ' : ''}<Link href={`/city/${c.slug}/`} style={{ textDecoration: 'underline' }}>{c.name}</Link></span>)}.</p>
      </header>
      <Calendar rows={list.map(row)} cities={cities} distances={distances} buildDay={BUILD_DAY} />
      {undated.length > 0 && (
        <section className="rail-card" style={{ marginTop: 16 }}>
          <header className="rail-head"><h2>Date not announced</h2></header>
          <ul className="plain">{undated.map((r) => <li key={r.slug}><Link href={`/race/${r.slug}/`}>{r.name}</Link></li>)}</ul>
        </section>
      )}
    </main>
  );
}
