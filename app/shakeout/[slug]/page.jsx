import Link from 'next/link';
import { notFound } from 'next/navigation';
import ShakeoutPanel from '@/components/ShakeoutPanel';
import { raceBySlug, shakeoutBySlug, shakeouts } from '@/lib/data';
import { clockLabel, longDate, mapsUrl } from '@/lib/format';

export function generateStaticParams() {
  return shakeouts.map((shakeout) => ({ slug: shakeout.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const shakeout = shakeoutBySlug(slug);
  if (!shakeout) return {};
  const race = raceBySlug(shakeout.race);
  return {
    title: `${shakeout.title} · Shakeout in ${shakeout.city} · RunCal`,
    description: `${shakeout.title}. ${longDate(shakeout.date)} at ${clockLabel(shakeout.time)}, ${shakeout.place}.${race ? ` Before ${race.name}.` : ''}`,
  };
}

export default async function ShakeoutPage({ params }) {
  const { slug } = await params;
  const shakeout = shakeoutBySlug(slug);
  if (!shakeout) notFound();
  const race = raceBySlug(shakeout.race);

  return (
    <main className="shell">
      <Link href={race ? `/race/${race.slug}/` : '/'} className="back">
        <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true">
          <path d="M8.5 3L4.5 7l4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        {race ? race.name : 'All races'}
      </Link>

      <header className="race-head">
        <div className="eyebrow">
          <span>Shakeout</span>
          <span className="sep">·</span>
          <span>{shakeout.city}</span>
          <span className="sep">·</span>
          <span>
            {longDate(shakeout.date)}, {clockLabel(shakeout.time)}
          </span>
        </div>
        <h1 className="race-title">{shakeout.title}</h1>
        <p className="blurb">{shakeout.note}</p>
      </header>

      <ShakeoutPanel shakeout={shakeout} race={race} />

      <section className="section">
        <div className="section-head">
          <h2 className="sec">The details</h2>
        </div>
        <dl className="detail-grid">
          <div className="detail">
            <dt>When</dt>
            <dd>
              <b>{longDate(shakeout.date)}</b>
              <br />
              {clockLabel(shakeout.time)}, about {Math.round((shakeout.durationMins / 60) * 10) / 10} hours
            </dd>
          </div>
          <div className="detail">
            <dt>Where</dt>
            <dd>
              {shakeout.place}
              <br />
              <a href={mapsUrl(shakeout.mapsQuery)} target="_blank" rel="noreferrer noopener">
                Open in Maps
              </a>
            </dd>
          </div>
          <div className="detail">
            <dt>Host</dt>
            <dd>{shakeout.host}</dd>
          </div>
          {race ? (
            <div className="detail">
              <dt>Race</dt>
              <dd>
                <Link href={`/race/${race.slug}/`}>{race.name}</Link>
                <br />
                {longDate(race.date)}, {race.city}
              </dd>
            </div>
          ) : null}
        </dl>
        <p className="note">
          Shakeouts are organised by runners, not by the race. This one is sample data in a
          preview build, so nobody is actually meeting yet.
        </p>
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
