'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { useApp } from '@/components/AppState';
import { races, undatedRaces, racePeople } from '@/lib/data';
import { avatarClass, initials, monthLabel, parts } from '@/lib/format';

const DISTANCE_FILTERS = [
  { key: 'all', label: 'Any distance' },
  { key: '5', label: '5K', test: (km) => km === 5 },
  { key: '10', label: '10K', test: (km) => km === 10 },
  { key: 'half', label: 'Half', test: (km) => km > 20 && km < 22 },
  { key: 'full', label: 'Marathon', test: (km) => km > 42 && km < 43 },
  { key: 'long', label: '25K and up', test: (km) => km > 24 },
];

function AvatarStack({ people }) {
  return (
    <div className="stack" aria-hidden="true">
      {people.slice(0, 3).map((person) => (
        <span key={person.id} className={avatarClass(person.name)}>
          {initials(person.name)}
        </span>
      ))}
    </div>
  );
}

export default function Feed() {
  const { city, going } = useApp();
  const [month, setMonth] = useState('all');
  const [distance, setDistance] = useState('all');

  const sorted = useMemo(
    () => races.slice().sort((a, b) => (a.date < b.date ? -1 : 1)),
    [],
  );

  const months = useMemo(() => {
    const seen = [];
    for (const race of sorted) {
      const key = race.date.slice(0, 7);
      if (!seen.includes(key)) seen.push(key);
    }
    return seen;
  }, [sorted]);

  const counts = useMemo(() => {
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

  return (
    <main className="shell">
      <section className="hero">
        <p className="kicker">India · races ahead</p>
        <h1 className="display">
          Every race. <em>And who else</em> is running it.
        </h1>
        <p className="lede">
          Real Indian races, the people going, and the ones in your city. Add a race to your
          calendar, then find a shakeout before the start line.
        </p>
      </section>

      <div className="filters">
        <div className="chiprow" role="group" aria-label="Month">
          <button
            type="button"
            className="chip"
            aria-pressed={month === 'all'}
            onClick={() => setMonth('all')}
          >
            All dates
          </button>
          {months.map((key) => (
            <button
              key={key}
              type="button"
              className="chip"
              aria-pressed={month === key}
              onClick={() => setMonth(key)}
            >
              {monthLabel(key)}
              <span className="n">{counts[key]}</span>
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
        <span>
          {visible.length} {visible.length === 1 ? 'race' : 'races'}
        </span>
        <span>Going counts are sample data</span>
      </div>

      {visible.length === 0 ? (
        <p className="empty">Nothing matches those two filters yet. Try a wider date or distance.</p>
      ) : (
        <ol className="racelist">
          {visible.map((race) => {
            const people = racePeople[race.slug];
            const isGoing = going.includes(race.slug);
            const total = people.length + (isGoing ? 1 : 0);
            const near = people.filter((p) => p.city === city).length + (isGoing ? 1 : 0);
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
                      <span>{race.city}</span>
                      <span className="sep">·</span>
                      <span>{race.distances.join(' · ')}</span>
                    </div>
                    {race.dateStatus === 'provisional' ? (
                      <div className="race-meta">
                        <span className="tag warn">Provisional date</span>
                      </div>
                    ) : null}
                  </div>
                  <div className="going">
                    <AvatarStack people={people} />
                    <span className="gcount">{total} going</span>
                    {near > 0 ? (
                      <span className="near">
                        {near} in {city}
                      </span>
                    ) : null}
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
        <div>
          {undatedRaces.map((race) => (
            <div key={race.slug} className="undated-row">
              <div>
                <div className="race-name">{race.name}</div>
                <div className="why">{race.note}</div>
              </div>
              <div className="tba">{race.city}</div>
            </div>
          ))}
        </div>
      </section>

      <footer className="foot">
        <p>
          RunCal is a calendar for Indian road racing. Dates link to the organiser&rsquo;s own page,
          and each one was checked on 14 December 2026.
        </p>
        <p>
          This is a preview build. The people and shakeouts shown are sample data, and a race you
          mark as going is remembered on this device only.
        </p>
      </footer>
    </main>
  );
}
