'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { useApp } from '@/components/AppState';
import { useAllCounts } from '@/lib/counts';
import { races, undatedRaces } from '@/lib/data';
import { monthLabel, parts } from '@/lib/format';

const DISTANCE_FILTERS = [
  { key: 'all', label: 'Any distance' },
  { key: '5', label: '5K', test: (km) => km === 5 },
  { key: '10', label: '10K', test: (km) => km === 10 },
  { key: 'half', label: 'Half', test: (km) => km > 20 && km < 22 },
  { key: 'full', label: 'Marathon', test: (km) => km > 42 && km < 43 },
  { key: 'long', label: '25K and up', test: (km) => km > 24 },
];

function daysTo(iso) {
  const now = new Date();
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.parse(iso + 'T00:00:00Z') - today) / 86400000);
}

export default function Feed() {
  const { city, going } = useApp();
  const counts = useAllCounts();
  const [month, setMonth] = useState('all');
  const [distance, setDistance] = useState('all');
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  const sorted = useMemo(() => races.slice().sort((a, b) => (a.date < b.date ? -1 : 1)), []);

  const months = useMemo(() => {
    const seen = [];
    for (const race of sorted) {
      const key = race.date.slice(0, 7);
      if (!seen.includes(key)) seen.push(key);
    }
    return seen;
  }, [sorted]);

  const monthCounts = useMemo(() => {
    const map = {};
    for (const race of sorted) {
      const key = race.date.slice(0, 7);
      map[key] = (map[key] || 0) + 1;
    }
    return map;
  }, [sorted]);

  const visible = sorted.filter((race) => {
    if (month !== 'all' && race.date.slice(0, 7) !== month) return false;
    if (distance !== 'all') {
      const filter = DISTANCE_FILTERS.find((f) => f.key === distance);
      if (!race.km.some(filter.test)) return false;
    }
    return true;
  });

  const cityCount = new Set(sorted.map((r) => r.city)).size;
  const next = sorted[0];
  const nextDays = mounted ? daysTo(next.date) : null;

  return (
    <main className="shell">
      <section className="hero">
        <p className="kicker">India · race calendar</p>
        <h1 className="display">
          Every race. <em>And who else</em> is running it.
        </h1>
        <p className="lede">Real Indian races, the people going, and the ones in your city.</p>
        <div className="statbar">
          <span><b>{sorted.length}</b> races</span>
          <span className="sep">·</span>
          <span><b>{cityCount}</b> cities</span>
          <span className="sep">·</span>
          <span>{nextDays !== null && nextDays >= 0 ? <>next in <b>{nextDays}</b> {nextDays === 1 ? 'day' : 'days'}</> : 'season done'}</span>
        </div>
      </section>

      <section className="nextup" aria-label="Next up">
        <div className="resultline">
          <span>Next up</span>
          <span>This month</span>
        </div>
        <div className="ncards">
          {sorted.slice(0, 3).map((race) => {
            const p = parts(race.date);
            const c = counts[race.slug];
            return (
              <Link key={race.slug} href={`/race/${race.slug}/`} className="ncard">
                <span className="ndate">{p.day}<em>{p.mon}</em></span>
                <span className="nname">{race.name}</span>
                <span className="nmeta">{race.city} · {race.distances[0]}</span>
                <span className="ncount">{c && c.total ? `${c.total} going` : 'Be the first'}</span>
              </Link>
            );
          })}
        </div>
      </section>

      <div className="filters">
        <div className="chiprow" role="group" aria-label="Month">
          <button type="button" className="chip" aria-pressed={month === 'all'} onClick={() => setMonth('all')}>
            All dates
          </button>
          {months.map((key) => (
            <button key={key} type="button" className="chip" aria-pressed={month === key} onClick={() => setMonth(key)}>
              {monthLabel(key)}
              <span className="n">{monthCounts[key]}</span>
            </button>
          ))}
        </div>
        <div className="chiprow" role="group" aria-label="Distance">
          {DISTANCE_FILTERS.map((filter) => (
            <button
              key={filter.key}
              type="button"
              className="chip"
              aria-pressed={distance === filter.key}
              onClick={() => setDistance(filter.key)}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      <div className="resultline">
        <span>{visible.length} {visible.length === 1 ? 'race' : 'races'}</span>
        <span>Dates checked 14 Dec 2026</span>
      </div>

      {visible.length === 0 ? (
        <p className="empty">Nothing matches those two filters yet. Try a wider date or distance.</p>
      ) : (
        <ol className="racelist">
          {visible.map((race) => {
            const p = parts(race.date);
            const c = counts[race.slug];
            const near = (c && c.byCity && c.byCity[city]) || 0;
            const days = mounted ? daysTo(race.date) : null;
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
                      <span>{race.city}</span>
                      <span className="sep">·</span>
                      <span>{race.distances.join(' · ')}</span>
                    </div>
                    <div className="race-meta">
                      {days !== null && days >= 0 ? <span>in {days} {days === 1 ? 'day' : 'days'}</span> : null}
                      {c && c.total ? (
                        <>
                          <span className="sep">·</span>
                          <span>{c.total} going</span>
                          {near ? <><span className="sep">·</span><span>{near} in {city}</span></> : null}
                        </>
                      ) : (
                        <>
                          <span className="sep">·</span>
                          <span className="quiet">nobody going yet</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="going">
                    {going.includes(race.slug) ? (
                      <span className="near">You&rsquo;re going</span>
                    ) : (
                      <svg className="chev" width="9" height="15" viewBox="0 0 9 15" fill="none" aria-hidden="true">
                        <path d="M1.5 1.5L7 7.5l-5.5 6" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    )}
                  </div>
                </Link>
              </li>
            );
          })}
        </ol>
      )}

      <section className="undated">
        <div className="resultline">
          <span>No date yet</span>
          <span>Not guessed</span>
        </div>
        {undatedRaces.map((race) => (
          <div key={race.slug} className="undated-row">
            <div>
              <div className="race-name">{race.name}</div>
              <div className="why">{race.note}</div>
            </div>
            <div className="tba">{race.city}</div>
          </div>
        ))}
      </section>

      <footer className="foot">
        <p>Every date links to the organiser&rsquo;s own page, checked 14 December 2026.</p>
      </footer>
    </main>
  );
}
