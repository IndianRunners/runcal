'use client';
// Races this runner could get to from where they are now. The longest run comes from their activities, or from the slider.
import { useState } from 'react';
import { RaceRow } from '@/components/calendar/Calendar';
import { useToday } from '@/components/calendar/RegBadge';
import { useActivities } from '@/components/account/useAthlete';
import { longestRun, reach } from '@/lib/adapt';

const NAME = { marathon: 'Marathon', 'half-marathon': 'Half marathon', '10k': '10K', '5k': '5K' };

function List({ title, rows, longest, buildDay }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return null;
  return (
    <section className="card cal static">
      <h3 className="month-head">{title} <span className="n">{rows.length}</span></h3>
      <div className="list">
        {(all ? rows : rows.slice(0, 3)).map(({ r, m }) => (
          <div key={r.slug} className="reach">
            <RaceRow r={r} buildDay={buildDay} />
            <p className="reach-why"><b>{NAME[m.bucket]}.</b> {m.ready ? 'Your long run already covers it.' : `Take your long run from ${longest} to ${m.need} km. You have ${m.weeks} weeks.`}</p>
          </div>
        ))}
      </div>
      {!all && rows.length > 3 && <button type="button" className="btn" style={{ margin: 12 }} onClick={() => setAll(true)}>Show {rows.length - 3} more</button>}
    </section>
  );
}

export default function Match({ rows, buildDay }) {
  const today = useToday(buildDay);
  const mine = longestRun(useActivities());
  const [picked, setPicked] = useState(null);
  const longest = picked ?? Math.min(mine ?? 8, 35);
  const found = rows.filter((r) => r.date >= today).map((r) => ({ r, m: reach(r, longest, Date.parse(`${today}T12:00:00+05:30`)) })).filter((x) => x.m);
  return (
    <div className="tool">
      <section className="card card-pad reach-set">
        <label>Your longest run in the last six weeks<br /><b>{longest} km</b>
          <input type="range" min="2" max="35" value={longest} onChange={(e) => setPicked(Number(e.target.value))} />
        </label>
        {mine && picked === null && <p className="src">From your activities. Move it to see what a longer run opens up.</p>}
      </section>
      <div className="tool" aria-live="polite">
        <List title="Build up to these" rows={found.filter((x) => !x.m.ready)} longest={longest} buildDay={buildDay} />
        <List title="Ready now" rows={found.filter((x) => x.m.ready)} longest={longest} buildDay={buildDay} />
        {!found.length && <p className="note">Nothing dated is close enough yet. A slightly longer run changes that.</p>}
      </div>
      <p className="src">A rule of thumb: the long run grows by a tenth a week, with a lighter week every fourth and rest before the race. Hills and altitude ask for more. Go by how you feel, and ask a doctor if you are coming back from an injury.</p>
    </div>
  );
}
