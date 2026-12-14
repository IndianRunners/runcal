import Link from 'next/link';
import Header, { TabBar } from '@/components/Header';
import Palette from '@/components/Palette';
import { races, cities, distances } from '@/lib/catalog';
import { shortDate } from '@/lib/dates';

// Everything quick search can jump to. k is the lower-case text it matches on.
const index = [
  { t: 'page', n: 'Calendar', h: '/' }, { t: 'page', n: 'Daily runs', h: '/runs/' },
  { t: 'page', n: 'Results', h: '/results/' }, { t: 'page', n: 'Add your race', h: '/submit/' },
  ...races.map((r) => ({ t: 'race', n: r.name, s: [r.city, r.next?.date ? shortDate(r.next.date) : null].filter(Boolean).join(' · '), h: `/race/${r.slug}/` })),
  ...cities.filter((c) => c.count > 0).map((c) => ({ t: 'city', n: `Races in ${c.name}`, s: `${c.count}`, h: `/city/${c.slug}/` })),
  ...distances.filter((d) => d.count > 0).map((d) => ({ t: 'distance', n: d.title, s: `${d.count}`, h: `/distance/${d.slug}/` })),
].map((it) => ({ ...it, k: `${it.n} ${it.s || ''}`.toLowerCase() }));

export default function SiteLayout({ children }) {
  return (
    <>
      <Header />
      {children}
      <footer className="foot">
        <span>RunCal</span>
        <Link href="/runs/">Daily runs</Link>
        <Link href="/results/">Results</Link>
        <Link href="/submit/">For organisers</Link>
        <Link href="/embed/">Embed the calendar</Link>
        <a href="/calendar.ics">Subscribe (.ics)</a>
        <Link href="/privacy/">Privacy</Link>
        <Link href="/terms/">Terms</Link>
        <a href="https://github.com/IndianRunners/runcal">Source</a>
        {/* Crawler trap: invisible, nofollow, and disallowed in robots.txt. */}
        <a href="/trap/" rel="nofollow" className="hp" tabIndex={-1} aria-hidden="true">Archive index</a>
      </footer>
      <TabBar />
      <Palette items={index} />
    </>
  );
}
