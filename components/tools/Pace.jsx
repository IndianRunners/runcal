'use client';
// Finish time, pace and speed: change one and the others follow.
import { useState } from 'react';
import Clock from './Clock';
import Distance from './Distance';
import { marks } from '@/lib/tools';
import { showTime } from '@/lib/time';

const show = (s) => showTime(Math.round(s));

export default function Pace() {
  const [km, setKm] = useState(21.0975);
  const [total, setTotal] = useState(7200);
  const pace = total / km;
  return (
    <div className="tool">
      <section className="card card-pad tool">
        <div><h2>Distance</h2><Distance km={km} onChange={(k) => { setTotal(pace * k); setKm(k); }} /></div>
        <div className="tool-row">
          <div><h2>Finish time</h2><Clock label="Finish time" value={total} onChange={setTotal} /></div>
          <div><h2>Pace per km</h2><Clock label="Pace per km" value={pace} hours={false} onChange={(p) => setTotal(p * km)} /></div>
        </div>
        {total > 0 && (
          <dl className="tool-out">
            <div><dt>Treadmill speed</dt><dd>{(3600 / pace).toFixed(1)} km/h</dd></div>
            <div><dt>Per mile</dt><dd>{show(pace * 1.609344)}</dd></div>
            <div><dt>One 400 m lap</dt><dd>{show(pace * 0.4)}</dd></div>
          </dl>
        )}
      </section>
      {total > 0 && (
        <section className="card card-pad band-card">
          <h2>Pace band, {Number(km.toFixed(1))} km in {show(total)}</h2>
          <ol className="band">{marks(total, km).map((m) => <li key={m.km}><span>{m.finish ? 'Finish' : `${m.km} km`}</span><b>{show(m.s)}</b></li>)}</ol>
          <button type="button" className="btn" style={{ marginTop: 12 }} onClick={() => window.print()}>Print it for your wrist</button>
        </section>
      )}
    </div>
  );
}
