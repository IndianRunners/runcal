import Link from 'next/link';
import Feed from '@/components/Feed';
import { citiesIndex, distancesIndex, DATE_CHECKED } from '@/lib/site';

export default function Page() {
  const cities = citiesIndex();
  const distances = distancesIndex();

  return (
    <>
      <Feed />

      <section className="shell browse" aria-label="Browse races">
        <div className="section-head">
          <h2 className="sec">Browse by city</h2>
          <span className="sec-note">{cities.length} cities</span>
        </div>
        <div className="browse-links">
          {cities.map((city) => (
            <Link key={city.slug} href={`/city/${city.slug}/`}>
              Races in {city.name}
              <span>{city.count}</span>
            </Link>
          ))}
        </div>

        <div className="section-head">
          <h2 className="sec">Browse by distance</h2>
          <span className="sec-note">{distances.length} distances</span>
        </div>
        <div className="browse-links">
          {distances.map((distance) => (
            <Link key={distance.slug} href={`/distance/${distance.slug}/`}>
              {distance.name} races in India
              <span>{distance.races.length}</span>
            </Link>
          ))}
        </div>

        <footer className="foot">
          <p>Dates checked {DATE_CHECKED}. Each race links to the organiser page it was checked against.</p>
        </footer>
      </section>
    </>
  );
}
