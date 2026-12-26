import Link from 'next/link';
import Calendar from '@/components/calendar/Calendar';
import { cities, distances, upcoming, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, crumbs, ld } from '@/lib/seo';

export const metadata = {
  title: 'AIMS and World Athletics marathons in India',
  description: 'Marathons and running races in India listed by AIMS or carrying a World Athletics label, with dates, cities and registration deadlines. Each one links to its listing.',
  alternates: { canonical: '/certified/' },
};

export default function CertifiedPage() {
  const list = upcoming.filter((r) => r.certified.length);
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList('AIMS and World Athletics races in India', list))} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], ['Certified races', '/certified/']]))} />
      <nav className="crumbs"><Link href="/">Calendar</Link><span>/</span><span>Certified races</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>AIMS and World Athletics races in India</h1>
        <p>{list.length} upcoming races that AIMS lists or World Athletics labels. Open a race for its listing.</p>
        <p>Chasing a qualifying time? Boston asks for a certified marathon course. Check yours against <a href="https://www.baa.org/races/boston-marathon/qualify" target="_blank" rel="noopener" style={{ textDecoration: 'underline' }}>Boston’s own rules</a> before you count on it.</p>
      </header>
      <Calendar rows={list.map(row)} cities={cities} distances={distances} buildDay={BUILD_DAY} />
    </main>
  );
}
