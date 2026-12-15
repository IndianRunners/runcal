import Link from 'next/link';
import Header, { TabBar } from '@/components/ui/Header';
import Palette from '@/components/ui/Palette';
import { races, cities, distances, months, slugify } from '@/lib/catalog';
import { RUN_CITIES } from '@/lib/runs';
import { shortDate } from '@/lib/dates';

// Everything quick search can jump to. k is the lower-case text it matches on.
const index = [
  { t: 'page', n: 'Calendar', h: '/' }, { t: 'page', n: 'Daily runs', h: '/runs/' },
  { t: 'page', n: 'Shakeout runs', h: '/shakeout-runs/' }, { t: 'page', n: 'Add your race', h: '/submit/' },
  ...RUN_CITIES.map((c) => ({ t: 'page', n: `Runs in ${c}`, h: `/runs/${slugify(c)}/` })),
  ...races.map((r) => ({ t: 'race', n: r.name, s: [r.city, r.next?.date ? shortDate(r.next.date) : null].filter(Boolean).join(' · '), h: `/race/${r.slug}/` })),
  ...cities.filter((c) => c.count > 0).map((c) => ({ t: 'city', n: `Races in ${c.name}`, s: `${c.count}`, h: `/city/${c.slug}/` })),
  ...distances.filter((d) => d.count > 0).map((d) => ({ t: 'distance', n: d.title, s: `${d.count}`, h: `/distance/${d.slug}/` })),
].map((it) => ({ ...it, k: `${it.n} ${it.s || ''}`.toLowerCase() }));

// Footer credits. A url turns the name into a link.
const CREDITS = {
  maker: { name: 'Aakash Kamdi', url: null },
  backer: { name: 'PunRunners', url: null },
};
const Credit = ({ lead, name, url }) => (
  <span>{lead} {url ? <a href={url} target="_blank" rel="noopener">{name}</a> : <b>{name}</b>}</span>
);

// The big running cities first, then the rest by number of races.
const TOP = [...cities].filter((c) => c.count > 0).sort((a, b) => RUN_CITIES.includes(b.name) - RUN_CITIES.includes(a.name) || b.count - a.count).slice(0, 8);

export default function SiteLayout({ children }) {
  return (
    <>
      <Header />
      {children}
      <footer className="foot">
        <div className="foot-cols">
          <nav aria-label="Races by city">
            <h2>Races by city</h2>
            {TOP.map((c) => <Link key={c.slug} href={`/city/${c.slug}/`}>{c.name}</Link>)}
          </nav>
          <nav aria-label="Races by distance">
            <h2>By distance</h2>
            {distances.filter((d) => d.count > 0).map((d) => <Link key={d.slug} href={`/distance/${d.slug}/`}>{d.title}</Link>)}
          </nav>
          <nav aria-label="Races by month">
            <h2>By month</h2>
            {months.slice(0, 8).map((m) => <Link key={m.slug} href={`/month/${m.slug}/`}>{m.name}</Link>)}
          </nav>
          <nav aria-label="Runs">
            <h2>Runs</h2>
            <Link href="/runs/">Open runs</Link>
            <Link href="/shakeout-runs/">Shakeout runs</Link>
            {RUN_CITIES.slice(0, 6).map((c) => <Link key={c} href={`/runs/${slugify(c)}/`}>Runs in {c}</Link>)}
          </nav>
          <nav aria-label="RunCal">
            <h2>RunCal</h2>
            <Link href="/submit/">For organisers</Link>
            <Link href="/embed/">Embed</Link>
            <a href="/calendar.ics">Calendar feed</a>
            <Link href="/privacy/">Privacy</Link>
            <Link href="/terms/">Terms</Link>
          </nav>
        </div>
        <p className="credits">
          <Credit {...CREDITS.maker} lead="Created by" />
          <Credit {...CREDITS.backer} lead="Powered by" />
        </p>
        {/* Crawler trap: invisible, nofollow, and disallowed in robots.txt. */}
        <a href="/trap/" rel="nofollow" className="hp" tabIndex={-1} aria-hidden="true">Archive index</a>
      </footer>
      <TabBar />
      <Palette items={index} />
    </>
  );
}
