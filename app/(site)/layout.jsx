import Link from 'next/link';
import CLUBS from '@/data/clubs.json';
import Header, { TabBar } from '@/components/ui/Header';
import Palette from '@/components/ui/Palette';
import { races, cities, distances, states, slugify, BUILD_DAY } from '@/lib/catalog';
import { RUN_CITIES } from '@/lib/runs';
import { shortDate, daysBetween, parts } from '@/lib/dates';

// "5 Dec" is next December when it is already mid-December: far-off dates carry their year.
const when = (iso) => (daysBetween(BUILD_DAY, iso) > 300 ? `${shortDate(iso)} ${parts(iso).year}` : shortDate(iso));

// Everything quick search can jump to. k is the lower-case text it matches on.
const index = [
  { t: 'page', n: 'Calendar', h: '/' }, { t: 'page', n: 'All races', h: '/races/' }, { t: 'page', n: 'Races this weekend', h: '/weekend/' }, { t: 'page', n: 'Runner tools', h: '/tools/' }, { t: 'page', n: 'Pace calculator', h: '/pace/' }, { t: 'page', n: 'Race time predictor', h: '/predict/' }, { t: 'page', n: 'Run-walk timer', h: '/timer/' }, { t: 'page', n: 'Race morning', h: '/race-morning/' }, { t: 'page', n: 'Daily runs', h: '/runs/' },
  { t: 'page', n: 'Shakeout runs', h: '/shakeout-runs/' }, { t: 'page', n: 'Race checklist', h: '/checklist/' }, { t: 'page', n: 'Compare races', h: '/compare/' }, { t: 'page', n: 'Certified races', h: '/certified/' }, { t: 'page', n: 'Follow a runner live', h: '/checklist/#live' }, { t: 'page', n: 'Your running, drawn', h: '/routes/' }, { t: 'page', n: 'How RunCal works', h: '/guide/' }, { t: 'page', n: 'Race countdown for Chrome', h: '/extension/' }, { t: 'page', n: 'Add your race', h: '/submit/' },
  ...CLUBS.map((c) => ({ t: 'page', n: c.name, s: c.city, h: `/clubs/${c.slug}/` })),
  ...RUN_CITIES.map((c) => ({ t: 'page', n: `Runs in ${c}`, h: `/runs/${slugify(c)}/` })),
  ...races.map((r) => ({ t: 'race', n: r.name, s: [r.city, r.next?.date ? when(r.next.date) : null].filter(Boolean).join(' · '), h: `/race/${r.slug}/` })),
  ...cities.filter((c) => c.count > 0).map((c) => ({ t: 'city', n: `Races in ${c.name}`, s: `${c.count}`, h: `/city/${c.slug}/` })),
  ...states.map((s) => ({ t: 'city', n: `Races in ${s.name}`, h: `/state/${s.slug}/` })),
  ...distances.filter((d) => d.count > 0).map((d) => ({ t: 'distance', n: d.title, s: `${d.count}`, h: `/distance/${d.slug}/` })),
].map((it) => ({ ...it, k: `${it.n} ${it.s || ''}`.toLowerCase() }));

// Footer credits. A url turns the name into a link.
const CREDITS = {
  maker: { name: 'Aakash Kamdi', url: null },
  backer: { name: 'PunRunners', url: null },
};
const CONTACT = 'hello@aakashkamdi.com';
const Credit = ({ lead, name, url }) => (
  <span>{lead} {url ? <a href={url} target="_blank" rel="noopener">{name}</a> : <b>{name}</b>}</span>
);

export default function SiteLayout({ children }) {
  return (
    <>
      <Header />
      {children}
      <footer className="foot">
        <nav aria-label="Site">
          <Link href="/about/">RunCal explained</Link>
          <Link href="/guide/">Every feature</Link>
          <Link href="/guide/#suggest">Suggest a feature</Link>
          <Link href="/races/">All races</Link>
          <Link href="/tools/">Runner tools</Link>
          <Link href="/runs/">Runs</Link>
          <Link href="/shakeout-runs/">Shakeout runs</Link>
          <Link href="/checklist/">Race checklist</Link>
          <Link href="/submit/">For organisers</Link>
          <a href="/calendar.ics">Calendar feed</a>
          <Link href="/privacy/">Privacy</Link>
          <Link href="/terms/">Terms</Link>
        </nav>
        <p className="credits">
          <Credit {...CREDITS.maker} lead="Created by" />
          <Credit {...CREDITS.backer} lead="Powered by" />
          <span>Any issue? <a href={`mailto:${CONTACT}`}>{CONTACT}</a></span>
        </p>
        {/* Crawler trap: invisible, nofollow, and disallowed in robots.txt. */}
        <a href="/trap/" rel="nofollow" className="hp" tabIndex={-1} aria-hidden="true">Archive index</a>
      </footer>
      <TabBar />
      <Palette items={index} />
    </>
  );
}
