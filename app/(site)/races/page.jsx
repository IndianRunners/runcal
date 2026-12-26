import Link from 'next/link';
import Calendar from '@/components/calendar/Calendar';
import { races, upcoming, undated, cities, distances, row, BUILD_DAY, SEASON } from '@/lib/catalog';
import { itemList, crumbs, ld } from '@/lib/seo';

export const metadata = {
  title: `All running races in India ${SEASON}`,
  description: `Every race on RunCal, big and small, on one calendar: ${upcoming.length} upcoming marathons, half marathons, 10Ks and ultras across India, by month, city and distance.`,
  alternates: { canonical: '/races/' },
};

export default function RacesPage() {
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList('All upcoming running races in India', upcoming))} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], ['All races', '/races/']]))} />
      <header className="page-head">
        <h1>All {races.length} races</h1>
        <p>Big and small, across India. See them on the <Link href="/map/" style={{ textDecoration: 'underline' }}>3D map</Link>. Short links work too: <Link href="/city/pune/">runcal.link/pune</Link>, <Link href="/state/maharashtra/">/maharashtra</Link>, <Link href="/weekend/">/weekend</Link>.</p>
      </header>
      <Calendar rows={upcoming.map(row)} cities={cities} distances={distances} buildDay={BUILD_DAY} sheet />
      {undated.length > 0 && (
        <section className="rail-card" style={{ marginTop: 16 }}>
          <header className="rail-head"><h2>Next date not announced</h2></header>
          <ul className="plain">{undated.map((r) => <li key={r.slug}><Link href={`/race/${r.slug}/`}>{r.name}</Link></li>)}</ul>
        </section>
      )}
    </main>
  );
}
