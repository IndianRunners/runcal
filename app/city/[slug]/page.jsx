import Link from 'next/link';
import { notFound } from 'next/navigation';
import { longDate, parts } from '@/lib/format';
import { absolute, citiesIndex, cityBySlug, DATE_CHECKED, distanceSlug, SITE_NAME } from '@/lib/site';

export function generateStaticParams() {
  return citiesIndex().map((city) => ({ slug: city.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const city = cityBySlug(slug);
  if (!city) return {};

  const url = absolute(`/city/${city.slug}/`);
  const names = city.races.slice(0, 3).map((race) => race.name).join(', ');
  const title = `Races in ${city.name} — ${city.count} ${city.count === 1 ? 'race' : 'races'} and who is going`;
  const description = `${city.count} ${city.count === 1 ? 'race' : 'races'} in ${city.name}: ${names}. Dates, distances, and the runners in ${city.name} going to each one. Next up ${city.races[0].name} on ${longDate(city.races[0].date)}.`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      title,
      description,
      url,
      siteName: SITE_NAME,
      type: 'website',
      images: [{ url: absolute('/og.png'), width: 1200, height: 630, alt: `Races in ${city.name} on RunCal` }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [absolute('/og.png')] },
  };
}

export default async function CityPage({ params }) {
  const { slug } = await params;
  const city = cityBySlug(slug);
  if (!city) notFound();

  const distances = [...new Set(city.races.flatMap((race) => race.distances))];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `Races in ${city.name}`,
    numberOfItems: city.count,
    itemListElement: city.races.map((race, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: absolute(`/race/${race.slug}/`),
      name: race.name,
    })),
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'All races', item: absolute('/') },
      { '@type': 'ListItem', position: 2, name: city.name, item: absolute(`/city/${city.slug}/`) },
    ],
  };

  return (
    <main className="shell">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />

      <Link href="/" className="back">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M8.5 3L4.5 7l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        All races
      </Link>

      <header className="race-head">
        <div className="eyebrow">
          <span>City</span>
          <span className="sep">·</span>
          <span>{city.count} {city.count === 1 ? 'race' : 'races'}</span>
        </div>
        <h1 className="race-title">Races in {city.name}</h1>
        <p className="blurb">
          Every race on the RunCal calendar in {city.name}, soonest first. Each one shows how many
          people are going and how many of them are in {city.name}.
        </p>
      </header>

      <ol className="racelist">
        {city.races.map((race) => {
          const p = parts(race.date);
          return (
            <li key={race.slug}>
              <Link href={`/race/${race.slug}/`} className="race-row">
                <div className="date">
                  {p.day}
                  <span>{p.mon}</span>
                </div>
                <div>
                  <div className="race-name">{race.name}</div>
                  <div className="race-meta">
                    <span>{longDate(race.date)}</span>
                    <span className="sep">·</span>
                    <span>{race.distances.join(' · ')}</span>
                  </div>
                </div>
                <div className="going">
                  <svg className="chev" width="9" height="15" viewBox="0 0 9 15" fill="none" aria-hidden="true">
                    <path d="M1.5 1.5L7 7.5l-5.5 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                </div>
              </Link>
            </li>
          );
        })}
      </ol>

      <section className="section">
        <div className="section-head">
          <h2 className="sec">Distances run in {city.name}</h2>
        </div>
        <div className="browse-links">
          {distances.map((label) => (
            <Link key={label} href={`/distance/${distanceSlug(label)}/`}>
              {label}
            </Link>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="sec">Other cities</h2>
        </div>
        <div className="browse-links">
          {citiesIndex()
            .filter((other) => other.slug !== city.slug)
            .map((other) => (
              <Link key={other.slug} href={`/city/${other.slug}/`}>
                {other.name}
                <span>{other.count}</span>
              </Link>
            ))}
        </div>
      </section>

      <footer className="foot">
        <p>Dates checked {DATE_CHECKED}. Each race links to the organiser page it was checked against.</p>
      </footer>
    </main>
  );
}
