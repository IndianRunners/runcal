import Link from 'next/link';
import { notFound } from 'next/navigation';
import AddToCalendar from '@/components/AddToCalendar';
import GoingButton from '@/components/GoingButton';
import PeopleBlock from '@/components/PeopleBlock';
import { raceBySlug, races } from '@/lib/data';
import { longDate, parts } from '@/lib/format';
import { absolute, DATE_CHECKED, distanceSlug, SITE_NAME, slugify } from '@/lib/site';

export function generateStaticParams() {
  return races.map((race) => ({ slug: race.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const race = raceBySlug(slug);
  if (!race) return {};

  const url = absolute(`/race/${race.slug}/`);
  const title = `${race.name} ${longDate(race.date)} — ${race.city}`;
  const description = `${race.name} on ${longDate(race.date)} in ${race.city}. Distances: ${race.distances.join(', ')}. See who is going, who is in your city, and add it to your calendar.`;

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
      images: [{ url: absolute('/og.png'), width: 1200, height: 630, alt: `${race.name}, ${race.city}` }],
    },
    twitter: { card: 'summary_large_image', title, description, images: [absolute('/og.png')] },
  };
}

export default async function RacePage({ params }) {
  const { slug } = await params;
  const race = raceBySlug(slug);
  if (!race) notFound();

  const p = parts(race.date);

  // schema.org Event so a search result can carry the date and the place.
  // No offers block: no entry price is confirmed for any race on the calendar,
  // and an invented price is worse than none.
  const eventLd = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name: race.name,
    startDate: race.date,
    endDate: race.date,
    eventStatus: 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    description: race.blurb,
    url: absolute(`/race/${race.slug}/`),
    image: [absolute('/og.png')],
    location: {
      '@type': 'Place',
      name: `${race.city}, India`,
      address: {
        '@type': 'PostalAddress',
        addressLocality: race.city,
        ...(race.state ? { addressRegion: race.state } : {}),
        addressCountry: 'IN',
      },
    },
    organizer: {
      '@type': 'Organization',
      name: race.sourceLabel,
      url: race.sourceUrl,
    },
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'All races', item: absolute('/') },
      { '@type': 'ListItem', position: 2, name: race.city, item: absolute(`/city/${slugify(race.city)}/`) },
      { '@type': 'ListItem', position: 3, name: race.name, item: absolute(`/race/${race.slug}/`) },
    ],
  };

  return (
    <main className="shell">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(eventLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(crumbs) }} />
      <Link href="/" className="back">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M8.5 3L4.5 7l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        All races
      </Link>

      <header className="race-head">
        <div className="eyebrow">
          <Link href={`/city/${slugify(race.city)}/`}>{race.city}</Link>
          <span className="sep">·</span>
          <span>
            {p.dow} {Number(p.day)} {p.mon} {p.year}
          </span>
        </div>
        <h1 className="race-title">{race.name}</h1>
        <div className="tagrow">
          {race.distances.map((distance) => (
            <Link key={distance} href={`/distance/${distanceSlug(distance)}/`} className="tag">
              {distance}
            </Link>
          ))}
          {race.dateStatus === 'provisional' ? <span className="tag warn">Provisional date</span> : null}
        </div>
        <p className="blurb">{race.blurb}</p>
      </header>

      <div className="actions">
        <GoingButton slug={race.slug} />
        <AddToCalendar race={race} />
        <p className="btn-sub">
          The calendar file works with Google, Apple and Outlook today. Direct Google Calendar
          sync is next.
        </p>
      </div>

      <PeopleBlock slug={race.slug} />

      <section className="section">
        <div className="section-head">
          <h2 className="sec">Shakeouts before this race</h2>
          <span className="sec-note">None yet</span>
        </div>

        <div className="empty-card">
            <strong>No shakeout yet.</strong>
            <p>
              A shakeout is the easy run people do together in their own city in the weeks before a
              race, so the start line is not the first time anyone meets. Nobody has started one for
              this race.
            </p>
            <p>
              The first one is usually a runner who just wants company on a long run, and it does not
              need to be more than a time and a gate.
            </p>
        </div>

        <div className="ghost-card">
          <strong>Starting one is not switched on yet</strong>
          When it is, this is where you would pick a route, a time and a meeting point, and everyone
          going to this race who lives near you would see it.
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="sec">Race details</h2>
        </div>
        <dl className="detail-grid">
          <div className="detail">
            <dt>Date</dt>
            <dd>
              <b>{longDate(race.date)}</b>
              {race.dateNote ? (
                <>
                  <br />
                  {race.dateNote}
                </>
              ) : null}
            </dd>
          </div>
          <div className="detail">
            <dt>Where</dt>
            <dd>
              {race.city}
              {race.state ? `, ${race.state}` : ''}
            </dd>
          </div>
          <div className="detail">
            <dt>Distances</dt>
            <dd>{race.distances.join(' · ')}</dd>
          </div>
          <div className="detail">
            <dt>Organiser</dt>
            <dd>
              <a href={race.sourceUrl} target="_blank" rel="noreferrer noopener">
                {race.sourceLabel}
              </a>
              <br />
              <span style={{ fontSize: '12.5px', color: 'var(--muted)' }}>
                Date checked {DATE_CHECKED}
              </span>
            </dd>
          </div>
        </dl>
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="sec">More races</h2>
        </div>
        <div className="browse-links">
          <Link href={`/city/${slugify(race.city)}/`}>All races in {race.city}</Link>
          {race.distances.map((distance) => (
            <Link key={distance} href={`/distance/${distanceSlug(distance)}/`}>
              {distance} races in India
            </Link>
          ))}
        </div>
      </section>

      <footer className="foot">
        <p>
          RunCal is an independent race calendar. Race dates belong to the organisers; entry and
          cut-off details live on their pages.
        </p>
      </footer>
    </main>
  );
}
