'use client';
// The calendar: filters, a month strip and a dense race list.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { monthKey, monthShort, monthName, parts, regState } from '@/lib/dates';
import { priceFrom, inr } from '@/lib/distance';
import RegBadge, { useToday } from './RegBadge';
import FollowButton from './FollowButton';
import { useSession } from './Session';
import Icon from './Icon';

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
      {shown.map((d) => <span key={d} className="dist">{distLabel(d)}</span>)}
      {sorted.length > shown.length && <span className="dist more">+{sorted.length - shown.length}</span>}
    </span>
  );
}

export function RaceRow({ r, buildDay, showCity = true }) {
  const p = r.date ? parts(r.date) : null;
  const price = priceFrom(r.entry_price);
  return (
    <div className="row">
      <div className={`row-date${p ? '' : ' tba'}`} aria-hidden="true">
        {p ? <><span className="d">{p.day}</span><span className="w">{p.dow}</span></> : <span className="w">TBA</span>}
      </div>
      <div className="row-main">
        <Link href={`/race/${r.slug}/`} className="row-name stretch">
          {r.name}
          {r.verified && <span className="verified" title="Claimed by the organiser"><Icon name="badge" size={14} /></span>}
        </Link>
        <span className="row-sub">
          {showCity && <>{r.city}</>}
          {r.cert && <span className="cert" title="Certified course"><Icon name="badge" size={11} />{r.cert}</span>}
          {r.status === 'provisional' && <span className="prov">Provisional date</span>}
          {!r.date && <span className="tba-note">Date to be announced</span>}
        </span>
      </div>
      <Distances list={r.distances} />
      <span className="row-reg"><RegBadge ed={r} buildDay={buildDay} /></span>
      <span className="row-price">{price !== null ? <>from {inr(price)}</> : null}</span>
      <span className="row-act"><FollowButton compact raceId={r.raceId} name={r.name} closes={r.registration_closes} /></span>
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
  const [q, setQ] = useState('');
  const [city, setCity] = useState(lockCity || '');
  const [dist, setDist] = useState(lockDistance || '');
  const [openOnly, setOpenOnly] = useState(false);
  const today = useToday(buildDay);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return scoped.filter((r) =>
      (near || !city || r.citySlug === city) &&
      (!dist || r.buckets.includes(dist)) &&
      (!needle || `${r.name} ${r.city} ${r.state}`.toLowerCase().includes(needle)) &&
      (!openOnly || ['open', 'closing'].includes(regState(r, today).kind)));
  }, [scoped, near, q, city, dist, openOnly, today]);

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

  const reset = () => { setQ(''); if (!lockCity) setCity(''); if (!lockDistance) setDist(''); setOpenOnly(false); };
  const filteredOn = q || (!lockCity && city) || (!lockDistance && dist) || openOnly;

  return (
    <div className="cal">
      {split && (
        <div className="scope" role="tablist" aria-label="Which races">
          <button role="tab" aria-selected={!near} className={!near ? 'on' : ''} onClick={() => setScope('flagship')}>Flagship<span>{flagshipCount}</span></button>
          <button role="tab" aria-selected={near} className={near ? 'on' : ''} onClick={() => setScope('near')}>
            {myCity ? <>Near you · {myCity.name}<span>{nearCount}</span></> : 'Near you'}
          </button>
        </div>
      )}
      <div className="cal-filters">
        <label className="search">
          <Icon name="search" />
          <input type="search" placeholder="Search races" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search races" />
        </label>
        {near && (
          <select className="select" value={myCity?.slug || ''} onChange={(e) => session.setCity(cities.find((c) => c.slug === e.target.value)?.name || '')} aria-label="Your city">
            <option value="" disabled>Your city</option>
            {cities.filter((c) => c.count > 0).sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.count})</option>)}
          </select>
        )}
        {!lockCity && !near && (
          <select className="select" value={city} onChange={(e) => setCity(e.target.value)} aria-label="City">
            <option value="">All cities</option>
            {cities.map((c) => ({ ...c, n: scoped.filter((r) => r.citySlug === c.slug).length })).filter((c) => c.n > 0)
              .map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.n})</option>)}
          </select>
        )}
        {!lockDistance && (
          <div className="seg" role="group" aria-label="Distance">
            <button className={!dist ? 'on' : ''} onClick={() => setDist('')}>Any</button>
            {distances.filter((d) => d.count > 0).map((d) => (
              <button key={d.slug} className={dist === d.slug ? 'on' : ''} onClick={() => setDist(dist === d.slug ? '' : d.slug)}>{d.name}</button>
            ))}
          </div>
        )}
        <button className={`btn small toggle ${openOnly ? 'on' : ''}`} aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>
          <span className="dot" />Entries open
        </button>
      </div>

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
            <p>Pick your city to see every race there, big and small.</p>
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
            {list.map((r) => <RaceRow key={r.slug} r={r} buildDay={buildDay} showCity={!lockCity} />)}
          </section>
        ))}
      </div>
    </div>
  );
}
