import Link from 'next/link';
import { notFound } from 'next/navigation';
import { races, raceBySlug, upcoming, distances, months, states, cityDistances, before, BUILD_DAY, SITE } from '@/lib/catalog';
import { longDate, medDate, monthKey, parts } from '@/lib/dates';
import { bucketsOf, km } from '@/lib/distance';
import FollowButton from '@/components/calendar/FollowButton';
import { Countdown, EntryFacts, RegTimeline, Going, PaceCalc, ShareRace } from '@/components/race/RaceLive';
import Bibs from '@/components/calendar/Bibs';
import RegBadge from '@/components/calendar/RegBadge';
import Checklist from '@/components/race/Checklist';
import Conditions from '@/components/race/Conditions';
import Shakeouts from '@/components/runs/Shakeouts';
import RoadToRace from '@/components/runs/RoadToRace';
import cities from '@/data/cities.json';
import { RaceRow } from '@/components/calendar/Calendar';
import { band } from '@/lib/band';
import Icon from '@/components/ui/Icon';
import { row } from '@/lib/catalog';
import { eventLd, crumbs, ld } from '@/lib/seo';

export const dynamicParams = false;
export function generateStaticParams() {
  return races.map((r) => ({ slug: r.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const r = raceBySlug(slug);
  if (!r) return {};
  const e = r.next || r.last;
  const when = `${medDate(r.next?.date || null)}${r.next?.date && r.next.status === 'provisional' ? ' (provisional)' : ''}`;
  const { registration_opens: opens, registration_closes: closes } = r.next || {};
  const entries = closes ? `Entries close ${medDate(closes)}.` : opens ? `Entries ${opens > BUILD_DAY ? 'open' : 'opened'} ${medDate(opens)}.` : r.next?.date ? 'The organiser has not published registration dates.' : '';
  const desc = [
    `${r.name}, ${r.city}.`,
    `${when}.`,
    e?.distances?.length ? `${e.distances.join(', ')}.` : '',
    entries,
    r.next?.date && !closes && !opens ? 'Cut-offs and results.' : 'Cut-offs, registration dates and results.',
  ].filter(Boolean).join(' ');
  return {
    title: r.next?.date ? `${r.name} ${parts(r.next.date).year}: date and registration` : `${r.name}: next date and results`,
    description: desc,
    alternates: { canonical: `/race/${r.slug}/` },
    openGraph: { title: r.name, description: desc, url: `/race/${r.slug}/`, siteName: 'RunCal', locale: 'en_IN', type: 'website' },
  };
}

const order = (d) => { const k = km(d); return k === null ? -1 : k; };

export default async function RacePage({ params }) {
  const { slug } = await params;
  const r = raceBySlug(slug);
  if (!r) notFound();
  const e = r.next;
  const last = r.last;
  const show = e || last;
  const dists = [...(show?.distances || [])].sort((a, b) => order(b) - order(a));
  const hasStarts = dists.some((d) => show?.start_times?.[d]);
  const hasCutoffs = dists.some((d) => show?.cutoffs?.[d]);
  const hasDistTable = dists.length > 0 && dists.some((d) => show.cutoffs?.[d] || show.start_times?.[d]);
  const where = [show?.venue, r.city, r.state].filter(Boolean).join(', ');
  const mapQ = encodeURIComponent([show?.venue, r.city, r.state, 'India'].filter(Boolean).join(', '));
  const warmups = before(r);
  const nearby = upcoming.filter((x) => x.slug !== r.slug && !warmups.includes(x) && x.citySlug === r.citySlug).slice(0, 3);
  const state = states.find((s) => s.name === r.state);
  const event = eventLd(r);
  const gcal = e?.date ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(r.name)}&dates=${e.date.replace(/-/g, '')}/${e.date.replace(/-/g, '')}&location=${mapQ}&details=${encodeURIComponent(`${SITE}/race/${r.slug}/`)}` : null;
  const month = e?.date ? months.find((m) => m.key === monthKey(e.date)) : null;
  const buckets = e ? r.buckets : bucketsOf(dists); // between editions, the last one's distances
  const sameDistance = distances.filter((d) => buckets.includes(d.slug));
  const lastResults = last?.results_url || r.results_archive_url;

  return (
    <main className="page">
      {event && <script type="application/ld+json" dangerouslySetInnerHTML={ld({ '@context': 'https://schema.org', ...event })} />}
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], [r.city, `/city/${r.citySlug}/`], [r.name, `/race/${r.slug}/`]]))} />
      <nav className="crumbs" aria-label="Breadcrumb">
        <Link href="/">Calendar</Link><span>/</span>
        <Link href={`/city/${r.citySlug}/`}>{r.city}</Link><span>/</span>
        <span>{r.name}</span>
      </nav>

      <div className="race" style={{ marginTop: 10 }}>
        <div className="race-main">
          <section className="card race-hero">
            <h1>
              {r.name}
              {r.verified && <span className="badge-v" title="This race is managed by its organiser"><Icon name="badge" size={13} />Verified organiser</span>}
              {r.certified.map((c) => (
                <a key={c.body} className="badge-v cert-link" href={c.source_url} target="_blank" rel="noopener noreferrer" title="Open the certifying body's listing">
                  <Icon name="badge" size={13} />{c.body}{c.label ? ` ${c.label}` : ''}
                </a>
              ))}
            </h1>
            {e?.date && <Bibs races={[{ slug: r.slug, name: r.name, city: r.city, date: e.date }]} buildDay={BUILD_DAY} here />}
            {r.legs?.length > 0 && (
              <p className="race-legs">
                <b>{r.discipline[0].toUpperCase() + r.discipline.slice(1)}</b>
                {r.legs.map((l, i) => <span key={i}>{{ swim: '🏊 Swim', bike: '🚴 Bike', run: '🏃 Run' }[l.sport]} {l.km} km</span>)}
              </p>
            )}
            <div className="race-meta">
              <span><Icon name="cal" />{longDate(e?.date || null)}</span>
              {e && <span className="reg-chip"><RegBadge ed={e} buildDay={BUILD_DAY} /></span>}
              <span><Icon name="pin" />{where}</span>
              {r.organiser && <span><Icon name="users" />{r.organiser}</span>}
            </div>
            {e?.status === 'provisional' && <p className="note">Provisional date. {e.registration_note}</p>}
            {(!e || !e.date) && last?.registration_note && <p className="note">Last edition: {last.registration_note}</p>}
            <div className="facts-wrap">
              <dl className="facts">
                <div className="fact"><dt>Race day</dt><dd>{e?.date ? medDate(e.date) : 'To be announced'}</dd></div>
                {dists.length > 0 && <div className="fact"><dt>Distances</dt><dd>{dists.join(' · ')}</dd></div>}
                {e && <EntryFacts ed={e} buildDay={BUILD_DAY} />}
              </dl>
            </div>
          </section>

          <Going editionId={e?.id} distances={e?.distances || []} raceName={r.name} past={!e} date={e?.date || null} where={r.city} url={`${SITE}/race/${r.slug}/`} />

          <RoadToRace raceId={r.id} editionId={e?.id} slug={r.slug} name={r.name} date={e?.date || null} />

          {e?.date && r.flagship && <Shakeouts slug={r.slug} name={r.name} date={e.date} />}

          {hasDistTable && (
            <section className="card">
              <div className="tbl-wrap">
                <table className="tbl">
                  <thead><tr><th>Distance</th>{hasStarts && <th>Start</th>}{hasCutoffs && <th>Cut-off</th>}</tr></thead>
                  <tbody>
                    {dists.filter((d) => show.start_times?.[d] || show.cutoffs?.[d]).map((d) => (
                      <tr key={d}>
                        <td><span className="dist" data-band={band(d)}>{d}</span></td>
                        {hasStarts && <td>{show.start_times?.[d] || ''}</td>}
                        {hasCutoffs && <td>{show.cutoffs?.[d] || ''}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <Checklist r={r} show={show} />

          {e?.date && <Conditions city={r.city} coords={cities[r.city] || null} date={e.date} startTimes={e.start_times} />}

          {show && <PaceCalc distances={show.distances || []} cutoffs={show.cutoffs} />}

          <div className="two">
            <section className="card card-pad">
              <h2>Getting there</h2>
              <dl className="kv" style={{ marginBottom: 12 }}>
                <dt>Start</dt><dd>{show?.venue || 'Venue not published yet'}</dd>
                <dt>City</dt><dd>{r.city}, {r.state}</dd>
              </dl>
              <div className="btn-row">
                <a className="btn" href={`https://www.google.com/maps/dir/?api=1&destination=${mapQ}`} target="_blank" rel="noopener"><Icon name="route" />Directions</a>
                <a className="btn" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`hotels near ${[show?.venue, r.city].filter(Boolean).join(', ')}`)}`} target="_blank" rel="noopener">Stays nearby</a>
              </div>
            </section>
            <section className="card card-pad">
              <h2>Results</h2>
              {(last || r.timing_partner) && (
                <dl className="kv" style={{ marginBottom: 12 }}>
                  {last && <><dt>Last edition</dt><dd>{medDate(last.date)}</dd></>}
                  {r.timing_partner && <><dt>Timed by</dt><dd>{r.timing_partner}</dd></>}
                </dl>
              )}
              {!last && <p className="muted" style={{ marginBottom: 12 }}>{lastResults ? 'Past editions on the organiser’s results page.' : 'No results published for a past edition yet.'}</p>}
              <div className="btn-row">
                {lastResults && (
                  <a className="btn" href={lastResults} target="_blank" rel="noopener"><Icon name="trophy" />{last?.results_url ? `${parts(last.date).year} results` : 'Results archive'}</a>
                )}
                <Link className="btn" href={`/finish/?race=${r.slug}`}>Make your finish card</Link>
              </div>
            </section>
          </div>

          {warmups.length > 0 && (
            <section className="card cal static">
              <h3 className="month-head">A shorter distance first, 2 to 8 weeks before</h3>
              <div className="list">{warmups.map((x) => <RaceRow key={x.slug} r={row(x)} buildDay={BUILD_DAY} />)}</div>
            </section>
          )}

          <nav className="browse more" aria-label="More races">
            <p>
              {e && <Link href={`/compare/?races=${r.slug}`}>Compare with another race</Link>}
              <Link href={`/city/${r.citySlug}/`}>Races in {r.city}</Link>
              {sameDistance.map((d) => <Link key={d.slug} href={`/distance/${d.slug}/`}>{d.title} in India</Link>)}
              {cityDistances.filter((x) => x.city.slug === r.citySlug && buckets.includes(x.distance.slug)).map((x) => <Link key={x.distance.slug} href={`/city/${r.citySlug}/${x.distance.slug}/`}>{x.distance.title} in {r.city}</Link>)}
              {state && <Link href={`/state/${state.slug}/`}>Races in {r.state}</Link>}
              {month && <Link href={`/month/${month.slug}/`}>Races in {month.name}</Link>}
            </p>
          </nav>

          {nearby.length > 0 && (
            <section className="card cal static">
              <h3 className="month-head">Also in {r.city}</h3>
              <div className="list">{nearby.map((x) => <RaceRow key={x.slug} r={row(x)} buildDay={BUILD_DAY} showCity={false} />)}</div>
            </section>
          )}
        </div>

        <aside className="side">
          <section className="card card-pad" style={{ display: 'grid', gap: 14 }}>
            {e?.date && <Countdown date={e.date} buildDay={BUILD_DAY} startTimes={e.start_times} />}
            <div>
              <h2 style={{ marginBottom: 6 }}>Registration</h2>
              {e ? <RegTimeline ed={e} buildDay={BUILD_DAY} /> : <p className="muted">Opens when the organiser announces the next edition.</p>}
              {e?.registration_note && e.status !== 'provisional' && <p className="note" style={{ marginTop: 10 }}>{e.registration_note}</p>}
            </div>
            <div className="actions">
              <FollowButton raceId={r.id} name={r.name} />
              {r.official_url && <a className="btn dark" href={r.official_url} target="_blank" rel="noopener">Official site<Icon name="ext" size={14} /></a>}
              {e?.date && (
                <div className="actions-2">
                  <a className="btn" href={`/race/${r.slug}/calendar.ics`} download={`${r.slug}.ics`}><Icon name="cal" />Calendar</a>
                  <a className="btn" href={gcal} target="_blank" rel="noopener">Google Cal</a>
                </div>
              )}
              <ShareRace name={r.name} when={e?.date ? medDate(e.date) : ''} url={`${SITE}/race/${r.slug}/`} />
            </div>
          </section>
          {e && (
            <div className="mobile-bar">
              <FollowButton raceId={r.id} name={r.name} />
              {r.official_url && <a className="btn dark" href={r.official_url} target="_blank" rel="noopener">Official site</a>}
            </div>
          )}
          {show?.source_url && (
            <p className="src">
              Details checked {show.verified_on ? medDate(show.verified_on) : ''} against <a href={show.source_url} target="_blank" rel="noopener">{show.source_label || 'the source'}</a>.
              {' '}<Link href={`/submit/?race=${r.slug}`}>Correct or claim this race</Link>
            </p>
          )}
        </aside>
      </div>
    </main>
  );
}
