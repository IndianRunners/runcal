'use client';
// The calendar as a map in 3D: one pillar a city, taller with more races. three.js is fetched on this page only.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { monthKey, monthName, monthShort, shortDate, TBA } from '@/lib/dates';

export default function RaceMap({ cities }) {
  const box = useRef(null);
  const map = useRef(null);
  const [state, setState] = useState('loading'); // loading, ready, none (no 3D on this device)
  const [month, setMonth] = useState('');
  const [picked, setPicked] = useState(null);
  const [playing, setPlaying] = useState(false);

  const months = useMemo(() => [...new Set(cities.flatMap((c) => c.races.map((r) => monthKey(r.date))))].filter((k) => k !== 'tba').sort(), [cities]);
  const inMonth = (c) => (month ? c.races.filter((r) => monthKey(r.date) === month) : c.races);
  const total = cities.reduce((n, c) => n + inMonth(c).length, 0);

  useEffect(() => {
    let gone = false;
    import('./scene').then(({ scene }) => {
      if (gone) return;
      map.current = scene(box.current, cities, setPicked);
      setState('ready');
    }).catch(() => { if (!gone) setState('none'); });
    return () => { gone = true; map.current?.stop(); map.current = null; };
  }, [cities]);
  useEffect(() => {
    map.current?.counts(cities.map((c) => (month ? c.races.filter((r) => monthKey(r.date) === month) : c.races).length));
  }, [cities, month, state]);
  useEffect(() => { map.current?.pick(picked); }, [picked, state]);
  useEffect(() => {
    if (!playing) return undefined;
    const next = months[months.indexOf(month) + 1];
    const t = setTimeout(() => { if (next) setMonth(next); else { setMonth(''); setPlaying(false); } }, month ? 1300 : 0);
    return () => clearTimeout(t);
  }, [playing, month, months]);

  const city = picked === null ? null : cities[picked];
  const list = city ? inMonth(city) : [];
  return (
    <div className="race-map">
      <div className="map-view" ref={box} role="img" aria-label="Race cities of India in 3D. Choose a city below to read its races.">
        {state !== 'ready' && <p className="map-wait" role="status">{state === 'loading' ? 'Drawing the map…' : 'This device cannot draw the 3D map. Choose a city below.'}</p>}
      </div>
      <p className="map-now" aria-live="polite"><b>{month ? monthName(month) : 'Every race'}</b> {total} {total === 1 ? 'race' : 'races'}</p>
      <div className="picks map-months">
        <button type="button" onClick={() => { if (!playing) setMonth(''); setPlaying(!playing); }}>{playing ? 'Pause' : 'Play the season'}</button>
        <button type="button" className={month ? '' : 'on'} aria-pressed={!month} onClick={() => { setPlaying(false); setMonth(''); }}>All</button>
        {months.map((k) => (
          <button key={k} type="button" className={month === k ? 'on' : ''} aria-pressed={month === k} aria-label={monthName(k)} onClick={() => { setPlaying(false); setMonth(k); }}>
            {monthShort(k)}{months.some((o) => o < k && o.slice(5) === k.slice(5)) ? ` ${k.slice(0, 4)}` : ''}
          </button>
        ))}
      </div>
      <label className="field">City<select value={picked ?? ''} onChange={(e) => setPicked(e.target.value === '' ? null : Number(e.target.value))}>
        <option value="">All of India</option>
        {cities.map((c, i) => <option key={c.slug} value={i}>{c.name}</option>)}
      </select></label>
      {city && (
        <section className="card card-pad">
          <h2>{city.name}</h2>
          {list.length ? (
            <ul className="plain">{list.slice(0, 6).map((r) => <li key={r.slug}><Link href={`/race/${r.slug}/`}>{r.name}</Link> <span className="muted">{r.date ? shortDate(r.date) : TBA}</span></li>)}</ul>
          ) : <p className="muted">No race here in {monthName(month)}.</p>}
          <Link className="btn" style={{ marginTop: 12 }} href={`/city/${city.slug}/`}>All races in {city.name}</Link>
        </section>
      )}
    </div>
  );
}
