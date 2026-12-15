import Link from 'next/link';
import Calendar from '@/components/calendar/Calendar';
import HomeRuns from '@/components/runs/HomeRuns';
import Icon from '@/components/ui/Icon';
import { upcoming, undated, cities, distances, months, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, ld } from '@/lib/seo';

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
        <Link href="/runs/?new=1"><Icon name="route" size={20} /><span><b>Host a run</b><small>Daily or weekend, open to join</small></span></Link>
        <Link href="/account/"><Icon name="share" size={20} /><span><b>Your page</b><small>One link to your races and runs</small></span></Link>
      </nav>
      <HomeRuns />
      <div id="races">
        <Calendar rows={rows} cities={cities} distances={distances} buildDay={BUILD_DAY} home />
      </div>
      <nav className="browse" aria-label="Browse races">
        <h2>By city</h2>
        <p>{cities.filter((c) => c.count > 0).map((c) => <Link key={c.slug} href={`/city/${c.slug}/`}>{c.name}</Link>)}</p>
        <h2>By distance</h2>
        <p>{distances.filter((d) => d.count > 0).map((d) => <Link key={d.slug} href={`/distance/${d.slug}/`}>{d.title}</Link>)}</p>
        <h2>By month</h2>
        <p>{months.map((m) => <Link key={m.slug} href={`/month/${m.slug}/`}>{m.name}</Link>)}</p>
        {undated.length > 0 && <>
          <h2>Date not announced</h2>
          <p>{undated.map((r) => <Link key={r.slug} href={`/race/${r.slug}/`}>{r.name}</Link>)}</p>
        </>}
      </nav>
    </main>
  );
}
