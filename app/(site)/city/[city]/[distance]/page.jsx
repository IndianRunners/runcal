import Link from 'next/link';
import { notFound } from 'next/navigation';
import Calendar from '@/components/calendar/Calendar';
import { cities, distances, cityDistances, upcoming, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, crumbs, ld } from '@/lib/seo';

export const dynamicParams = false;
export const generateStaticParams = () => cityDistances.map((x) => ({ city: x.city.slug, distance: x.distance.slug }));
const find = async (params) => { const p = await params; return cityDistances.find((x) => x.city.slug === p.city && x.distance.slug === p.distance); };

export async function generateMetadata({ params }) {
  const x = await find(params);
  if (!x) return {};
  return {
    title: `${x.distance.title} in ${x.city.name}`,
    description: `Upcoming ${x.distance.title.toLowerCase()} in ${x.city.name}, ${x.city.state}, with race dates, cut-offs and the day registration closes.`,
    alternates: { canonical: `/city/${x.city.slug}/${x.distance.slug}/` },
  };
}

export default async function CityDistancePage({ params }) {
  const x = await find(params);
  if (!x) notFound();
  const { city: c, distance: d } = x;
  const list = upcoming.filter((r) => r.citySlug === c.slug && r.buckets.includes(d.slug));
  const name = `${d.title} in ${c.name}`;
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList(name, list))} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], [c.name, `/city/${c.slug}/`], [d.title, `/city/${c.slug}/${d.slug}/`]]))} />
      <nav className="crumbs"><Link href="/">Calendar</Link><span>/</span><Link href={`/city/${c.slug}/`}>{c.name}</Link><span>/</span><span>{d.title}</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>{name}</h1>
        <p>{list.length ? `${list.length} upcoming, sorted by date.` : 'No upcoming race has a confirmed date yet.'} <Link href={`/city/${c.slug}/`} style={{ textDecoration: 'underline' }}>All races in {c.name}</Link> or <Link href={`/distance/${d.slug}/`} style={{ textDecoration: 'underline' }}>{d.title.toLowerCase()} across India</Link>.</p>
      </header>
      <Calendar rows={list.map(row)} cities={cities} distances={distances} buildDay={BUILD_DAY} lockCity={c.slug} lockDistance={d.slug} />
    </main>
  );
}
