'use client';

import { useState } from 'react';
import { useApp } from '@/components/AppState';
import { avatarClass, initials } from '@/lib/format';

export default function PeopleBlock({ slug, people }) {
  const { city, going } = useApp();
  const [expanded, setExpanded] = useState(false);

  const isGoing = going.includes(slug);
  const all = isGoing
    ? [{ id: 'you', name: 'You', city, note: 'You', you: true }, ...people]
    : people;
  const near = all.filter((person) => person.city === city);
  const elsewhere = all.filter((person) => person.city !== city);
  const ordered = [...near, ...elsewhere];
  const shown = expanded ? ordered : ordered.slice(0, 6);

  return (
    <section className="section">
      <div className="section-head">
        <h2 className="sec">Who&rsquo;s going</h2>
        <span className="sec-note">Sample data</span>
      </div>

      <div className="countline">
        <span className="big">{all.length}</span>
        <p>
          {all.length === 1 ? 'person going' : 'people going'}
          <br />
          <b>
            {near.length} in {city}
          </b>
        </p>
      </div>

      <ul className="people">
        {shown.map((person) => (
          <li key={person.id} className="person" data-you={person.you ? 'true' : 'false'}>
            <span className={avatarClass(person.name)} aria-hidden="true">
              {initials(person.name)}
            </span>
            <div>
              <div className="pname">{person.name}</div>
              <div className="pnote">{person.note}</div>
            </div>
            <span className="pcity">{person.city}</span>
          </li>
        ))}
      </ul>

      {ordered.length > 6 ? (
        <button type="button" className="linkish" onClick={() => setExpanded(!expanded)}>
          {expanded ? 'Show fewer' : `Show all ${ordered.length}`}
        </button>
      ) : null}

      <p className="note">
        {near.length > 0
          ? `${near.length} of them live in ${city}. Mark the race as going and you join that list.`
          : `Nobody from ${city} is on this one yet. Mark it as going and you are the first.`}
      </p>
    </section>
  );
}
