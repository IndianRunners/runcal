'use client';

import { useApp } from '@/components/AppState';
import { avatarClass, downloadIcs, initials, shakeoutIcs } from '@/lib/format';

export default function ShakeoutPanel({ shakeout, race }) {
  const { city, joined, toggleJoin } = useApp();
  const on = joined.includes(shakeout.slug);
  const all = on
    ? [{ id: 'you', name: 'You', city, note: 'You', you: true }, ...shakeout.people]
    : shakeout.people;
  const near = all.filter((person) => person.city === city);

  return (
    <>
      <div className="actions">
        <button
          type="button"
          className="btn btn-primary"
          data-on={on ? 'true' : 'false'}
          aria-pressed={on}
          onClick={() => toggleJoin(shakeout.slug)}
        >
          {on ? (
            <>
              <svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden="true">
                <path d="M3.5 9l3.4 3.4L13.5 5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              You&rsquo;re in
            </>
          ) : (
            <>
              <svg width="17" height="17" viewBox="0 0 17 17" fill="none" aria-hidden="true">
                <path d="M8.5 3.5v10M3.5 8.5h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
              Join this shakeout
            </>
          )}
        </button>
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => downloadIcs(`${shakeout.slug}.ics`, shakeoutIcs(shakeout, race))}
        >
          Add to calendar
        </button>
        <p className="btn-sub">
          {all.length} going, {near.length} from {city}. Nothing is charged and nothing is
          reserved, it is a meet-up.
        </p>
      </div>

      <section className="section">
        <div className="section-head">
          <h2 className="sec">Who&rsquo;s in</h2>
          <span className="sec-note">Sample data</span>
        </div>
        <ul className="people">
          {all.map((person) => (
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
      </section>
    </>
  );
}
