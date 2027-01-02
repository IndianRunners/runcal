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

export function RaceRow({ r, id, buildDay, showCity = true, showCert = true }) {
  const p = r.date ? parts(r.date) : null;
  return (
    <div className="row" id={id}>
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

// One month as a wall calendar. A race day jumps to its races in the list below.
function Sheet({ rows, today }) {
  const keys = [...new Set(rows.filter((r) => r.date).map((r) => monthKey(r.date)))].sort();
  const [picked, setPicked] = useState(null);
  const at = Math.max(0, keys.indexOf(picked)); // a filter can take the picked month away
  const key = keys[at];
  if (!key) return null;
  const [y, m] = key.split('-').map(Number);
  const blanks = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // weeks start on Monday
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return (
    <section className="month-sheet" aria-label={monthName(key)}>
      <header>
        <button type="button" className="btn small" disabled={!at} onClick={() => setPicked(keys[at - 1])} aria-label="Earlier month">‹</button>
        <h2 aria-live="polite">{monthName(key)}</h2>
        <button type="button" className="btn small" disabled={at === keys.length - 1} onClick={() => setPicked(keys[at + 1])} aria-label="Later month">›</button>
      </header>
      <div className="month-sheet-grid">
        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <span key={d} className="month-sheet-dow" aria-hidden="true">{d}</span>)}
        {Array.from({ length: days }, (_, i) => {
          const date = `${key}-${String(i + 1).padStart(2, '0')}`;
          const on = rows.filter((r) => r.date === date);
          const place = { className: `month-sheet-day${date === today ? ' today' : ''}`, style: i ? undefined : { gridColumnStart: blanks + 1 } };
          return on.length === 0 ? <span key={date} {...place}><b>{i + 1}</b></span> : (
            <a key={date} {...place} href={`#d-${date}`} aria-label={`${longDate(date)}: ${on.map((r) => r.name).join(', ')}`}>
              <b>{i + 1}</b>
              {on.slice(0, 2).map((r) => <span key={r.slug} className="month-sheet-race">{r.name}</span>)}
              {on.length > 2 && <span className="month-sheet-race more">+{on.length - 2} more</span>}
              <i>{on.length}</i>
            </a>
          );
        })}
      </div>
    </section>
  );
}

// sheet: the wall calendar and a place filter, for the page with every race.
// home: two tabs, the flagship races and every race in the runner's own city, which the device remembers.
export default function Calendar({ rows: all, cities, distances, buildDay, lockCity = null, lockDistance = null, sheet = false, home = false }) {
  const session = useSession();
  const [near, setNear] = useState(false);
  const myCity = cities.find((c) => c.name.toLowerCase() === (session.city || '').toLowerCase()) || null;
  const rows = useMemo(() => (!home ? all : all.filter((r) => (near ? r.citySlug === myCity?.slug : r.flagship))), [all, home, near, myCity]);
  const [undated, setUndated] = useState(false); // the long list with no date stays folded until asked for
  // '' is everywhere, 'pune' a city, 'state:Maharashtra' a state.
  const [city, setCity] = useState(lockCity || '');
  const [dist, setDist] = useState(lockDistance || '');
  const [openOnly, setOpenOnly] = useState(false);
  const today = useToday(buildDay);
  const shown = useMemo(() => distances.filter((d) => rows.some((r) => r.buckets.includes(d.slug))), [rows, distances]);
  const states = useMemo(() => [...new Set(rows.map((r) => r.state))].sort(), [rows]);

  const filtered = useMemo(() => {
    return rows.filter((r) =>
      // Built up to 8 hours ago: a race that has happened since leaves the list now.
      (!r.date || r.date >= today) &&
      (!city || (city.startsWith('state:') ? r.state === city.slice(6) : r.citySlug === city)) &&
      (!dist || r.buckets.includes(dist)) &&
      (!openOnly || ['open', 'closing'].includes(regState(r, today).kind)));
  }, [rows, city, dist, openOnly, today]);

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
    for (const r of rows) m.set(monthKey(r.date), 0);
    for (const r of filtered) m.set(monthKey(r.date), (m.get(monthKey(r.date)) || 0) + 1);
    return [...m.entries()].sort(([a], [b]) => byMonth(a, b));
  }, [rows, filtered]);
  const max = Math.max(1, ...allMonths.map(([, n]) => n));
  // A month that shows up twice (Dec 2026 and Dec 2027) gets its year.
  const repeated = useMemo(() => {
    const seen = new Map();
    for (const [k] of allMonths) if (k !== 'tba') seen.set(k.slice(5), (seen.get(k.slice(5)) || 0) + 1);
    return new Set(allMonths.map(([k]) => k).filter((k) => k !== 'tba' && seen.get(k.slice(5)) > 1));
  }, [allMonths]);

  const reset = () => { if (!lockCity) setCity(''); if (!lockDistance) setDist(''); setOpenOnly(false); };
  const filteredOn = (!lockCity && city) || (!lockDistance && dist) || openOnly;

  const inState = (x) => cities.filter((c) => c.state === x && rows.some((r) => r.citySlug === c.slug));

  // State first, then its cities: a short list instead of every city.
  const homes = cities.filter((c) => c.count > 0);
  const [pickState, setPickState] = useState('');
  const state = pickState || myCity?.state || '';
  const inHome = homes.filter((c) => c.state === state).sort((a, b) => a.name.localeCompare(b.name));
  const chooseState = (v) => {
    setPickState(v);
    const only = homes.filter((c) => c.state === v);
    if (only.length === 1) session.setCity(only[0].name); // nothing left to pick
  };
  const tab = (on, label, n) => <button type="button" aria-pressed={near === on} className={near === on ? 'on' : ''} onClick={() => { setNear(on); reset(); }}>{label}{n > 0 && <span>{n}</span>}</button>;

  return (
    <div className="cal">
      {home && (
        <div className="scope" role="group" aria-label="Which races">
          {tab(false, 'Flagship races', all.filter((r) => r.flagship).length)}
          {tab(true, myCity ? `In ${myCity.name}` : 'In your city', all.filter((r) => r.citySlug === myCity?.slug).length)}
        </div>
      )}
      {home && near && (
        <div className="scope-city">
          {!myCity && <p>Pick your state, then your city, to see every race there.</p>}
          <select className="select" value={state} onChange={(e) => chooseState(e.target.value)} aria-label="Your state">
            <option value="" disabled>State</option>
            {[...new Set(homes.map((c) => c.state))].sort().map((x) => <option key={x}>{x}</option>)}
          </select>
          <select className="select" value={myCity?.state === state ? myCity.slug : ''} disabled={!state} onChange={(e) => session.setCity(cities.find((c) => c.slug === e.target.value).name)} aria-label="Your city">
            <option value="" disabled>City</option>
            {inHome.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
          </select>
        </div>
      )}
      {!(lockCity && lockDistance) && rows.length > 0 && <div className="cal-filters">
        {!lockDistance && (
          <div className="seg" role="group" aria-label="Distance">
            <button className={!dist ? 'on' : ''} onClick={() => setDist('')}>All</button>
            {shown.map((d) => (
              <button key={d.slug} data-band={d.slug} className={dist === d.slug ? 'on' : ''} onClick={() => setDist(dist === d.slug ? '' : d.slug)}>{d.name}</button>
            ))}
            <button className={`open-only ${openOnly ? 'on' : ''}`} aria-pressed={openOnly} onClick={() => setOpenOnly(!openOnly)}>Entries open</button>
          </div>
        )}
        {sheet && (
          <select className="select" value={city} onChange={(e) => setCity(e.target.value)} aria-label="Place">
            <option value="">All of India</option>
            {states.map((x) => (
              <optgroup key={x} label={x}>
                {inState(x).length > 1 && <option value={`state:${x}`}>All of {x}</option>}
                {inState(x).map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
              </optgroup>
            ))}
          </select>
        )}
        {lockDistance && !lockCity && (
          <select className="select" value={city} onChange={(e) => setCity(e.target.value)} aria-label="City">
            <option value="">All cities</option>
            {cities.map((c) => ({ ...c, n: rows.filter((r) => r.citySlug === c.slug).length })).filter((c) => c.n > 0)
              .map((c) => <option key={c.slug} value={c.slug}>{c.name} ({c.n})</option>)}
          </select>
        )}
      </div>}

      {sheet ? <Sheet rows={filtered} today={today} /> : rows.length > 0 && (
      <nav className="months" aria-label="Months">
        {allMonths.map(([k, n]) => (
          <a key={k} href={`#m-${k}`} className={`month ${n ? '' : 'empty'}`} aria-label={`${monthName(k)}: ${n} races`}>
            <span className="bar"><i style={{ height: `${(n / max) * 100}%` }} /></span>
            <span className="mn">{monthShort(k)}{repeated.has(k) && ` ’${k.slice(2, 4)}`}</span>
            <span className="mc">{n}</span>
          </a>
        ))}
      </nav>
      )}

      <div className="list" role="list">
        {months.length === 0 && !(near && !myCity) && (
          <div className="empty-state">
            <p>No races match.</p>
            {filteredOn && <button className="btn small" onClick={reset}>Clear filters</button>}
          </div>
        )}
        {months.map(([k, list]) => (
          <section key={k} id={`m-${k}`} className="month-group" aria-label={monthName(k)}>
            <h3 className="month-head">{monthName(k)} <span>{list.length}</span></h3>
            {/* Folded, not left out: search engines follow the links in the page as it was built. */}
            <div hidden={k === 'tba' && sheet && !filteredOn && !undated}>
              {list.map((r, n) => <RaceRow key={r.slug} r={r} buildDay={buildDay} showCity={!lockCity && !near} id={sheet && r.date && r.date !== list[n - 1]?.date ? `d-${r.date}` : undefined} />)}
            </div>
            {k === 'tba' && sheet && !filteredOn && !undated && <button type="button" className="btn" style={{ margin: 14 }} onClick={() => setUndated(true)}>Show {list.length} races waiting for a date</button>}
          </section>
        ))}
      </div>
    </div>
  );
}
