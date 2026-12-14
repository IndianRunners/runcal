import Link from 'next/link';
import Calendar from '@/components/calendar/Calendar';
import { upcoming, undated, cities, distances, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, ld } from '@/lib/seo';

export default function Home() {
  const rows = upcoming.map(row);
  return (
    <main className="home">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList('Upcoming running races in India', upcoming))} />
      <div className="home-head">
        <h1>Every Indian race, <em>in one calendar.</em></h1>
      </div>
      <Calendar rows={rows} cities={cities} distances={distances} buildDay={BUILD_DAY} home />
      <nav className="browse" aria-label="Browse races">
        <h2>By city</h2>
        <p>{cities.filter((c) => c.count > 0).map((c) => <Link key={c.slug} href={`/city/${c.slug}/`}>{c.name}</Link>)}</p>
        <h2>By distance</h2>
        <p>{distances.filter((d) => d.count > 0).map((d) => <Link key={d.slug} href={`/distance/${d.slug}/`}>{d.title}</Link>)}</p>
        {undated.length > 0 && <>
          <h2>Date not announced</h2>
          <p>{undated.map((r) => <Link key={r.slug} href={`/race/${r.slug}/`}>{r.name}</Link>)}</p>
        </>}
      </nav>
    </main>
  );
}
