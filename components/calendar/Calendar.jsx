'use client';
// The calendar: filters, a month strip and a dense race list.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { monthKey, monthShort, monthName, parts, regState, longDate } from '@/lib/dates';
import RegBadge, { useToday } from '@/components/calendar/RegBadge';
import FollowButton from '@/components/calendar/FollowButton';
import { useSession } from '@/components/account/Session';
import Icon from '@/components/ui/Icon';
import { band } from '@/lib/band';

const DIST_ORDER = ['217K', '160K', '100K', '50K', '42.2K', '35K', '32.2K', '25K', '21.1K', '10K', '6K', '5K', '3K', '2K'];
// 'tba' (no date yet) after every real month.
const byMonth = (a, b) => (a === b ? 0 : a === 'tba' ? 1 : b === 'tba' ? -1 : a.localeCompare(b));
const distLabel = (d) => ({ '42.2K': 'Full', '21.1K': 'Half' }[d] || d);

function Distances({ list }) {
  const sorted = [...list].sort((a, b) => {
    const ia = DIST_ORDER.indexOf(a), ib = DIST_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
  });
  const shown = sorted.slice(0, 4);
  return (
    <span className="dists">
      {shown.map((d) => <span key={d} className="dist" data-band={band(d)}>{distLabel(d)}</span>)}
      {sorted.length > shown.length && <span className="dist more">+{sorted.length - shown.length}</span>}
    </span>
  );
}

export function RaceRow({ r, buildDay, showCity = true, showCert = true }) {
  const p = r.date ? parts(r.date) : null;
  return (
    <div className="row">
      <div className={`row-date${p ? '' : ' tba'}`} aria-hidden="true">
        {p ? <><span className="d">{p.day}</span><span className="w">{p.dow}</span></> : <span className="w">TBA</span>}
      </div>
      <div className="row-main">
        <Link href={`/race/${r.slug}/`} className="row-name stretch">
          {r.name}
          {/* The date beside the row is drawn for the eye; a screen reader hears it here. */}
          <span className="sr">, {r.date ? longDate(r.date) : 'date to be announced'}</span>
          {r.verified && <span className="verified" title="Claimed by the organiser"><Icon name="badge" size={14} /></span>}
        </Link>
        <span className="row-sub">
          {showCity && <>{r.city}</>}
          {showCert && r.cert && <span className="cert" title="Certified course"><Icon name="badge" size={11} />{r.cert}</span>}
          {r.going > 0 && <span className="going-n"><Icon name="users" size={12} />{r.going} going</span>}
          {r.status === 'provisional' && <span className="prov">Provisional date</span>}
          {!r.date && <span className="tba-note">Date to be announced</span>}
        </span>
      </div>
      {r.discipline && r.discipline !== 'run'
        ? <span className="dists"><span className="dist multi">{r.discipline[0].toUpperCase() + r.discipline.slice(1)}</span></span>
        : <Distances list={r.distances} />}
      <span className="row-reg"><RegBadge ed={r} buildDay={buildDay} quiet /></span>
      <span className="row-act"><FollowButton compact raceId={r.raceId} name={r.name} /></span>
    </div>
  );
}

// On the home page the list has two scopes: flagship races across India, and
// every race in the runner's own city. The city is remembered on the device.
export default function Calendar({ rows, cities, distances, buildDay, lockCity = null, lockDistance = null, home = false }) {
  const session = useSession();
  const split = home && rows.some((r) => r.flagship) && rows.some((r) => !r.flagship);
  const [scope, setScope] = useState('flagship');
  const myCity = cities.find((c) => c.name.toLowerCase() === (session.city || '').toLowerCase()) || null;
  const near = split && scope === 'near';
  const scoped = useMemo(() => (!split ? rows
    : near ? rows.filter((r) => myCity && r.citySlug === myCity.slug)
      : rows.filter((r) => r.flagship)), [rows, split, near, myCity]);
  const flagshipCount = useMemo(() => rows.filter((r) => r.flagship).length, [rows]);
  const nearCount = useMemo(() => (myCity ? rows.filter((r) => r.citySlug === myCity.slug).length : 0), [rows, myCity]);
  const [city, setCity] = useState(lockCity || '');
  const [dist, setDist] = useState(lockDistance || '');
  const [openOnly, setOpenOnly] = useState(false);
  const today = useToday(buildDay);

  const filtered = useMemo(() => {
    return scoped.filter((r) =>
      // Built up to 8 hours ago: a race that has happened since leaves the list now.
      (!r.date || r.date >= today) &&
      (near || !city || r.citySlug === city) &&
      (!dist || r.buckets.includes(dist)) &&
      (!openOnly || ['open', 'closing'].includes(regState(r, today).kind)));
  }, [scoped, near, city, dist, openOnly, today]);

  const months = useMemo(() => {
    const m = new Map();
    for (const r of filtered) {
      const k = monthKey(r.date);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(r);
    }
    return [...m.entries()].sort(([a], [b]) => byMonth(a, b));
  }, [filtered]);

  const allMonths = useMemo(() => {
    const m = new Map();
    for (const r of scoped) m.set(monthKey(r.date), 0);
    for (const r of filtered) m.set(monthKey(r.date), (m.get(monthKey(r.date)) || 0) + 1);
    return [...m.entries()].sort(([a], [b]) => byMonth(a, b));
  }, [scoped, filtered]);
  const max = Math.max(1, ...allMonths.map(([, n]) => n));
  // A month that shows up twice (Dec 2026 and Dec 2027) gets its year.
  const repeated = useMemo(() => {
    const seen = new Map();
    for (const [k] of allMonths) if (k !== 'tba') seen.set(k.slice(5), (seen.get(k.slice(5)) || 0) + 1);
    return new Set(allMonths.map(([k]) => k).filter((k) => k !== 'tba' && seen.get(k.slice(5)) > 1));
  }, [allMonths]);

  const reset = () => { if (!lockCity) setCity(''); if (!lockDistance) setDist(''); setOpenOnly(false); };
  const filteredOn = (!lockCity && city) || (!lockDistance && dist) || openOnly;

  // State first, then the cities in it: a short list instead of every city.
  const states = useMemo(() => [...new Set(cities.filter((c) => c.count > 0).map((c) => c.state))].sort(), [cities]);
  const [pickState, setPickState] = useState('');
  const state = pickState || myCity?.state || '';
  const inState = cities.filter((c) => c.count > 0 && c.state === state).sort((x, y) => x.name.localeCompare(y.name));
  const chooseState = (v) => {
    setPickState(v);
    const only = cities.filter((c) => c.count > 0 && c.state === v);
    if (only.length === 1) session.setCity(only[0].name); // one city in the state: nothing left to pick
  };
  const cityPicker = (
    <span className="place-pick">
      <select className="select" value={state} onChange={(e) => chooseState(e.target.value)} aria-label="Your state">
        <option value="" disabled>State</option>
        {states.map((x) => <option key={x} value={x}>{x}</option>)}
      </select>
      <select className="select" value={myCity && myCity.state === state ? myCity.slug : ''} disabled={!state} onChange={(e) => session.setCity(cities.find((c) => c.slug === e.target.value)?.name || '')} aria-label="Your city">
        <option value="" disabled>City</option>
        {inState.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
      </select>
    </span>
  );

  return (
    <div className="cal">
      {split && (
        <div className="scope" role="tablist" aria-label="Which races">
          <button role="tab" aria-selected={!near} className={!near ? 'on' : ''} onClick={() => setScope('flagship')}>Flagship races<span>{flagshipCount}</span></button>
          <button role="tab" aria-selected={near} className={near ? 'on' : ''} onClick={() => setScope('near')}>
            {myCity ? <>In {myCity.name}<span>{nearCount}</span></> : 'In your city'}
          </button>
        </div>
      )}
      {split && (
        <p className="scope-note">
          {near ? (myCity ? `Every race in ${myCity.name}, big and small.` : 'Every race in your city, big and small.')
            : 'The big-city marquee races and the destination races runners travel for.'}
        </p>
      )}
      {!(lockCity && lockDistance) && <div className="cal-filters">
        {!lockDistance && (
          <div className="seg" role="group" aria-label="Distance">
            <button className={!dist ? 'on' : ''} onClick={() => setDist('')}>All</button>
            {distances.filter((d) => d.count > 0).map((d) => (
              <button key={d.slug} data-band={d.slug} className={dist === d.slug ? 'on' : ''} onClick={() => setDist(dist === d.slug ? '' : d.slug)}>{d.name}</button>
            ))}
            <button className={`open-only ${openOnly ? 'on' : ''}`} aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>Entries open</button>
          </div>
        )}
        {near && myCity && cityPicker}
        {lockDistance && !lockCity && (
          <select className="select" value={city} onChange={(e) => setCity(e.target.value)} aria-label="City">
            <option value="">All cities</option>
            {cities.map((c) => ({ ...c, n: scoped.filter((r) => r.citySlug === c.slug).length })).filter((c) => c.n > 0)
              .map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.n})</option>)}
          </select>
        )}
      </div>}

      <nav className="months" aria-label="Months">
        {allMonths.map(([k, n]) => (
          <a key={k} href={`#m-${k}`} className={`month ${n ? '' : 'empty'}`} aria-label={`${monthName(k)}: ${n} races`}>
            <span className="bar"><i style={{ height: `${(n / max) * 100}%` }} /></span>
            <span className="mn">{monthShort(k)}{repeated.has(k) && ` ’${k.slice(2, 4)}`}</span>
            <span className="mc">{n}</span>
          </a>
        ))}
      </nav>

      <div className="list" role="list">
        {near && !myCity && (
          <div className="empty-state">
            <p>Pick your state, then your city, to see every race there.</p>
            {cityPicker}
          </div>
        )}
        {months.length === 0 && !(near && !myCity) && (
          <div className="empty-state">
            <p>No races match.</p>
            {filteredOn && <button className="btn small" onClick={reset}>Clear filters</button>}
          </div>
        )}
        {months.map(([k, list]) => (
          <section key={k} id={`m-${k}`} className="month-group" aria-label={monthName(k)}>
            <h3 className="month-head">{monthName(k)} <span>{list.length}</span></h3>
            {list.map((r) => <RaceRow key={r.slug} r={r} buildDay={buildDay} showCity={!lockCity && !near} />)}
          </section>
        ))}
      </div>
    </div>
  );
}
