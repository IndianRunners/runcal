import Link from 'next/link';
import Calendar from '@/components/calendar/Calendar';
import HomeRuns from '@/components/runs/HomeRuns';
import Icon from '@/components/ui/Icon';
import { upcoming, undated, cities, distances, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, ld } from '@/lib/seo';

// Search title: the years the calendar covers, read from the race dates.
const years = [...new Set(upcoming.filter((r) => r.next.date).map((r) => r.next.date.slice(0, 4)))].sort();
const span = years.length > 1 ? `${years[0]}-${years.at(-1).slice(2)}` : years[0] || '';
export const metadata = {
  title: { absolute: `Marathon calendar India ${span}: races, dates, registration · RunCal` },
  description: `${upcoming.length} marathons, half marathons, 10Ks and ultras in India for ${span}, with race dates and registration deadlines. See who is going, join group runs and shakeout runs, and share your season.`,
};

export default function Home() {
  const rows = upcoming.map(row);
  return (
    <main className="home">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList('Upcoming running races in India', upcoming))} />
      <div className="home-head">
        <h1>See who’s running. <em>Go together.</em></h1>
        <p>India’s running race calendar. Say you’re going to a marathon, host a run others can join, and share your whole season as one link.</p>
      </div>
      <nav className="start" aria-label="Start here">
        <a href="#races"><Icon name="users" size={20} /><span><b>I’m going</b><small>Pick a race, see who else is in</small></span></a>
        <Link href="/runs/?new=1"><Icon name="route" size={20} /><span><b>Host a run</b><small>Group run or race-week shakeout</small></span></Link>
        <Link href="/account/"><Icon name="share" size={20} /><span><b>Your page</b><small>One link to your races and runs</small></span></Link>
      </nav>
      <HomeRuns />
      <div id="races">
        <Calendar rows={rows} cities={cities} distances={distances} buildDay={BUILD_DAY} home />
      </div>
      <nav className="browse" aria-label="Browse races">
        <details>
          <summary>All {cities.filter((c) => c.count > 0).length} cities</summary>
          <p>{cities.filter((c) => c.count > 0).map((c) => <Link key={c.slug} href={`/city/${c.slug}/`}>{c.name}</Link>)}</p>
        </details>
        {undated.length > 0 && (
          <details>
            <summary>{undated.length} races with no date yet</summary>
            <p>{undated.map((r) => <Link key={r.slug} href={`/race/${r.slug}/`}>{r.name}</Link>)}</p>
          </details>
        )}
      </nav>
    </main>
  );
}
