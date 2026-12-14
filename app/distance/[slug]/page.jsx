import Link from 'next/link';
import { notFound } from 'next/navigation';
import { longDate, parts } from '@/lib/format';
import { absolute, citiesIndex, distanceBySlug, distancesIndex, DATE_CHECKED, SITE_NAME } from '@/lib/site';

export function generateStaticParams() {
  return distancesIndex().map((distance) => ({ slug: distance.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const distance = distanceBySlug(slug);
  if (!distance) return {};

  const url = absolute(`/distance/${distance.slug}/`);
  const names = distance.races.slice(0, 3).map((race) => race.name).join(', ');
  const title = `${distance.name} races in India — ${distance.races.length} on the calendar`;
  const description = `${distance.races.length} ${distance.name} races in India: ${names}. Dates, cities, and who is going to each one. Next up ${distance.races[0].name} on ${longDate(distance.races[0].date)}.`;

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
      images: [{ url: absolute('/og.png'), width: 1200, height: 630, alt: `${distance.name} races in India on RunCal` }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [absolute('/og.png')] },
  };
}

export default async function DistancePage({ params }) {
  const { slug } = await params;
  const distance = distanceBySlug(slug);
  if (!distance) notFound();

  const cityNames = [...new Set(distance.races.map((race) => race.city))];
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `${distance.name} races in India`,
    numberOfItems: distance.races.length,
    itemListElement: distance.races.map((race, index) => ({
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
      { '@type': 'ListItem', position: 2, name: distance.name, item: absolute(`/distance/${distance.slug}/`) },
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
          <span>Distance</span>
          <span className="sep">·</span>
          <span>{distance.races.length} {distance.races.length === 1 ? 'race' : 'races'}</span>
        </div>
        <h1 className="race-title">{distance.name} races in India</h1>
        <p className="blurb">
          Every {distance.name} on the RunCal calendar, soonest first, in {cityNames.join(', ')}.
        </p>
      </header>

      <ol className="racelist">
        {distance.races.map((race) => {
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
                    <span>{race.city}</span>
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
          <h2 className="sec">Cities with a {distance.name}</h2>
        </div>
        <div className="browse-links">
          {citiesIndex()
            .filter((city) => cityNames.includes(city.name))
            .map((city) => (
              <Link key={city.slug} href={`/city/${city.slug}/`}>
                {city.name}
              </Link>
            ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="sec">Other distances</h2>
        </div>
        <div className="browse-links">
          {distancesIndex()
            .filter((other) => other.slug !== distance.slug)
            .map((other) => (
              <Link key={other.slug} href={`/distance/${other.slug}/`}>
                {other.name}
                <span>{other.races.length}</span>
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
