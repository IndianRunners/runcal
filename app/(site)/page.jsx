import Link from 'next/link';
import Bibs from '@/components/calendar/Bibs';
import Calendar from '@/components/calendar/Calendar';
import HomeRuns from '@/components/runs/HomeRuns';
import Icon from '@/components/ui/Icon';
import { races, upcoming, cities, distances, months, states, row, BUILD_DAY, SEASON } from '@/lib/catalog';
import { itemList, ld } from '@/lib/seo';

const title = `RunCal · India’s Marathon & Race Calendar ${SEASON}`;
const description = `India’s flagship marathons and big-city races for ${SEASON}: race dates, registration deadlines and who is going. Join group runs and race-week shakeout runs, and share your season as one link.`;
export const metadata = {
  title: { absolute: title },
  description,
  openGraph: { title, description, url: '/', siteName: 'RunCal', locale: 'en_IN', type: 'website' },
  twitter: { card: 'summary_large_image', title, description },
};

export default function Home() {
  const flagship = upcoming.filter((r) => r.flagship);
  return (
    <main className="home">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList('Flagship running races in India', flagship))} />
      <div className="home-head">
        <h1>See who’s running. <em>Go together.</em></h1>
        <Bibs races={flagship.filter((r) => r.next.date).map((r) => ({ slug: r.slug, name: r.name, city: r.city, date: r.next.date }))} buildDay={BUILD_DAY} />
        <p>India’s running race calendar. Say you’re going to a marathon, host a run others can join, and share your whole season as one link. <Link href="/guide/">New here? See how it works</Link></p>
      </div>
      <nav className="start" aria-label="Start here">
        <a href="#races"><Icon name="users" size={20} /><span><b>I’m going</b><small>Pick a race, see who else is in</small></span></a>
        <Link href="/runs/?new=1"><Icon name="route" size={20} /><span><b>Host a run</b><small>Group run or race-week shakeout</small></span></Link>
        <Link href="/checklist/"><Icon name="badge" size={20} /><span><b>Check a race</b><small>Certified, roads, water, medical</small></span></Link>
        <Link href="/account/"><Icon name="share" size={20} /><span><b>Your page</b><small>One link to your races and runs</small></span></Link>
      </nav>
      <HomeRuns />
      <div id="races">
        <Calendar rows={upcoming.map(row)} cities={cities} distances={distances} buildDay={BUILD_DAY} home />
        <p className="all-races"><Link href="/races/">All {races.length} races</Link><Link href="/weekend/">This weekend</Link><Link href="/tools/">Your next run</Link></p>
      </div>
      <nav className="browse" aria-label="Browse races">
        <details>
          <summary>All {cities.filter((c) => c.count > 0).length} cities</summary>
          <p>{cities.filter((c) => c.count > 0).map((c) => <Link key={c.slug} href={`/city/${c.slug}/`}>{c.name}</Link>)}{states.map((s) => <Link key={s.slug} href={`/state/${s.slug}/`}>All of {s.name}</Link>)}</p>
        </details>
        <details>
          <summary>By distance and month</summary>
          <p>{distances.filter((d) => d.count > 0).map((d) => <Link key={d.slug} href={`/distance/${d.slug}/`}>{d.title}</Link>)}{months.map((m) => <Link key={m.slug} href={`/month/${m.slug}/`}>{m.name}</Link>)}<Link href="/certified/">Certified races</Link><Link href="/compare/">Compare races</Link></p>
        </details>
      </nav>
    </main>
  );
}
