import Link from 'next/link';
import { notFound } from 'next/navigation';
import Calendar, { Deadlines } from '@/components/Calendar';
import { cities, distances, distanceBySlug, upcoming, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, crumbs, ld } from '@/lib/seo';

export const dynamicParams = false;
export const generateStaticParams = () => distances.map((d) => ({ distance: d.slug }));

export async function generateMetadata({ params }) {
  const d = distanceBySlug((await params).distance);
  if (!d) return {};
  return {
    title: `${d.title} in India`,
    description: `${d.count} upcoming ${d.title.toLowerCase()} in India, with dates, cities, entry fees and registration deadlines.`,
    alternates: { canonical: `/distance/${d.slug}/` },
  };
}

export default async function DistancePage({ params }) {
  const d = distanceBySlug((await params).distance);
  if (!d) notFound();
  const rows = upcoming.filter((r) => r.buckets.includes(d.slug)).map(row);
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList(`${d.title} in India`, upcoming.filter((r) => r.buckets.includes(d.slug))))} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], [d.title, `/distance/${d.slug}/`]]))} />
      <nav className="crumbs"><Link href="/">Calendar</Link><span>/</span><span>Distance</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>{d.title} in India</h1>
        <p>{rows.length} upcoming, sorted by date. Other distances: {distances.filter((x) => x.slug !== d.slug && x.count).map((x, i) => <span key={x.slug}>{i ? ', ' : ''}<Link href={`/distance/${x.slug}/`} style={{ textDecoration: 'underline' }}>{x.title.toLowerCase()}</Link></span>)}.</p>
      </header>
      <div className="race">
        <Calendar rows={rows} cities={cities} distances={distances} buildDay={BUILD_DAY} lockDistance={d.slug} />
        <aside className="side"><Deadlines rows={rows} buildDay={BUILD_DAY} /></aside>
      </div>
    </main>
  );
}
