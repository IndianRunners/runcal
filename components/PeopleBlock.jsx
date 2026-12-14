'use client';

import { useApp } from '@/components/AppState';

export default function PeopleBlock({ slug }) {
  const { city, going } = useApp();
  const isGoing = going.includes(slug);

  return (
    <section className="section">
      <div className="section-head">
        <h2 className="sec">Who&rsquo;s going</h2>
        <span className="sec-note">Your city: {city}</span>
      </div>

      <div className="countline">
        <span className="big">{isGoing ? 1 : 0}</span>
        <p>
          {isGoing ? 'person going' : 'people going'}
          <br />
          <b>{isGoing ? `That is you, from ${city}` : 'Nobody yet'}</b>
        </p>
      </div>

      {isGoing ? (
        <ul className="people">
          <li className="person" data-you="true">
            <span className="av av-1" aria-hidden="true">
              YOU
            </span>
            <div>
              <div className="pname">You</div>
              <div className="pnote">Going</div>
            </div>
            <span className="pcity">{city}</span>
          </li>
        </ul>
      ) : null}

      <p className="note">
        {isGoing
          ? 'Saved on this device only, so nobody else can see it yet. Shared counts arrive when RunCal has a backend.'
          : 'Say you\u2019re going and your name is the only one on this race, which is a fine place to start. The list is saved on this device until there is a shared backend, so you are the one who can see it.'}
      </p>
    </section>
  );
}
