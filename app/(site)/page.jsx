import Link from 'next/link';
import Calendar from '@/components/Calendar';
import { upcoming, undated, cities, distances, row, BUILD_DAY } from '@/lib/catalog';
import { itemList, ld } from '@/lib/seo';

export default function Home() {
  const rows = upcoming.map(row);
  const flagship = upcoming.filter((r) => r.flagship).length;
  const cityCount = new Set(upcoming.map((r) => r.citySlug)).size;
  return (
    <main className="home">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(itemList('Upcoming running races in India', upcoming))} />
      <div className="home-head">
        <h1>Every Indian race, <em>in one calendar.</em></h1>
        <p className="stats">
          <span><b>{upcoming.length}</b> upcoming races</span>
          {flagship > 0 && flagship < upcoming.length && <span><b>{flagship}</b> flagship</span>}
          <span><b>{cityCount}</b> cities</span>
          <span>Tap the bell for a reminder before entries close</span>
        </p>
      </div>
      <div className="home-grid">
        <Calendar rows={rows} cities={cities} distances={distances} buildDay={BUILD_DAY} home />
        <aside className="rail">
          <section className="rail-card">
            <header className="rail-head"><h2>Browse</h2></header>
            <div className="chips">
              {cities.filter((c) => c.count > 0).slice(0, 10).map((c) => (
                <Link key={c.slug} className="chip" href={`/city/${c.slug}/`}>{c.name}<span>{c.count}</span></Link>
              ))}
            </div>
            <div className="chips">
              {distances.filter((d) => d.count > 0).map((d) => (
                <Link key={d.slug} className="chip" href={`/distance/${d.slug}/`}>{d.title}<span>{d.count}</span></Link>
              ))}
            </div>
          </section>
          {undated.length > 0 && (
            <section className="rail-card">
              <header className="rail-head"><h2>Date not announced</h2></header>
              <ul className="plain">
                {undated.map((r) => (
                  <li key={r.slug}><Link href={`/race/${r.slug}/`}>{r.name}</Link><small>{r.city}</small></li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
