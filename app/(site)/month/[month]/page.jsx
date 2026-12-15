import Link from 'next/link';
import { notFound } from 'next/navigation';
import Calendar from '@/components/calendar/Calendar';
import { cities, distances, months, monthBySlug, upcoming, row, BUILD_DAY } from '@/lib/catalog';
import { monthKey } from '@/lib/dates';
import { itemList, crumbs, ld } from '@/lib/seo';

export const dynamicParams = false;
export const generateStaticParams = () => months.map((m) => ({ month: m.slug }));

export async function generateMetadata({ params }) {
  const m = monthBySlug((await params).month);
  if (!m) return {};
  return {
    title: `Running races in India in ${m.name}: marathons, halfs and 10Ks`,
    description: `${m.count} running ${m.count === 1 ? 'race' : 'races'} in India in ${m.name}, with dates, cities, distances and registration deadlines.`,
    alternates: { canonical: `/month/${m.slug}/` },
  };
}

export default async function MonthPage({ params }) {
  const m = monthBySlug((await params).month);
  if (!m) notFound();
  const list = upcoming.filter((r) => r.next.date && monthKey(r.next.date) === m.key);
  const i = months.indexOf(m);
  const around = [months[i - 1], months[i + 1]].filter(Boolean);
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList(`Running races in India in ${m.name}`, list))} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], [m.name, `/month/${m.slug}/`]]))} />
      <nav className="crumbs"><Link href="/">Calendar</Link><span>/</span><span>Month</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>Running races in India in {m.name}</h1>
        <p>{list.length} {list.length === 1 ? 'race' : 'races'}, sorted by date.{around.length > 0 && <> Also: {around.map((x, n) => <span key={x.slug}>{n ? ', ' : ''}<Link href={`/month/${x.slug}/`} style={{ textDecoration: 'underline' }}>{x.name}</Link></span>)}.</>}</p>
      </header>
      <Calendar rows={list.map(row)} cities={cities} distances={distances} buildDay={BUILD_DAY} />
    </main>
  );
}
