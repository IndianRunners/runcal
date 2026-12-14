'use client';

import { useApp } from '@/components/AppState';
import { useRaceCounts } from '@/lib/counts';

export default function PeopleBlock({ slug }) {
  const { city, going, session } = useApp();
  const { total, byCity, people } = useRaceCounts(slug);
  const mine = going.includes(slug);
  const near = people.filter((p) => p.city === city);
  const shown = [...near, ...people.filter((p) => p.city !== city)].slice(0, 8);
  const count = total;

  return (
    <section className="section">
      <div className="section-head">
        <h2 className="sec">Who&rsquo;s going</h2>
        <span className="sec-note">{count ? `${count} from ${Object.keys(byCity).length} ${Object.keys(byCity).length === 1 ? 'city' : 'cities'}` : 'Nobody yet'}</span>
      </div>

      <div className="countline">
        <span className="big">{count}</span>
        <p>
          {count === 1 ? 'person going' : 'people going'}
          <br />
          <b>{byCity[city] ? `${byCity[city]} in ${city}` : `None in ${city} yet`}</b>
        </p>
      </div>

      {shown.length ? (
        <ul className="people">
          {shown.map((person, i) => (
            <li key={`${person.display_name}-${i}`} className="person">
              <span className="av av-1" aria-hidden="true">
                {person.display_name.slice(0, 2).toUpperCase()}
              </span>
              <div>
                <div className="pname">{person.display_name}</div>
                <div className="pnote">Going</div>
              </div>
              <span className="pcity">{person.city}</span>
            </li>
          ))}
        </ul>
      ) : null}

      <p className="note">
        {mine
          ? 'You are on this list. It is public: your name and city show to anyone looking at this race.'
          : session
            ? 'Tap I\u2019m going to put your name on this race. Your name and city are the only things shown.'
            : 'Sign in once and your name goes on the race, so the next person from ' + city + ' can see there is someone to run with.'}
      </p>
    </section>
  );
}
