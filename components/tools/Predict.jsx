'use client';
import { useState } from 'react';
import Clock from './Clock';
import Distance, { RACES } from './Distance';
import { predict } from '@/lib/tools';
import { showTime } from '@/lib/time';

export default function Predict() {
  const [km, setKm] = useState(10);
  const [time, setTime] = useState(3000);
  return (
    <div className="tool">
      <section className="card card-pad tool">
        <div><h2>A race you have run</h2><Distance km={km} onChange={setKm} /></div>
        <div><h2>Your time</h2><Clock label="Your time" value={time} onChange={setTime} /></div>
        {time > 0 && (
          <dl className="tool-out">
            {RACES.filter(([, k]) => k !== km).map(([name, k]) => {
              const t = predict(time, km, k);
              return <div key={name}><dt>{name}</dt><dd>{showTime(Math.round(t))}</dd><dt>{showTime(Math.round(t / k))} per km</dt></div>;
            })}
          </dl>
        )}
      </section>
      <p className="src">An estimate, not a promise. It uses Pete Riegel’s formula, which assumes you have trained for the longer distance. Heat, hills and crowds are not counted.</p>
    </div>
  );
}
