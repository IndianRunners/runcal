'use client';
// Race morning worked back from the start time. The minutes are the runner's own to set.
import { useState } from 'react';
import { morning } from '@/lib/tools';

const ASKS = [['early', 'At the venue before the start', 45], ['travel', 'Getting there', 30], ['ready', 'Getting ready', 30], ['food', 'Eat before the start', 150]];

export default function Morning({ races }) {
  const [start, setStart] = useState('05:30');
  const [pick, setPick] = useState('');
  const [mins, setMins] = useState(Object.fromEntries(ASKS.map(([k, , v]) => [k, v])));
  const race = races[Number(pick)];
  const plan = start ? morning(start, mins) : [];
  const text = `${pick ? `${race.name}, ${race.d}` : 'Race morning'}\n${plan.map((x) => `${x.clock}${x.dayBefore ? ' (night before)' : ''} ${x.what}`).join('\n')}`;
  return (
    <div className="tool">
      <section className="card card-pad tool">
        <div className="form-grid">
          <label className="field">Race<select value={pick} onChange={(e) => { setPick(e.target.value); if (e.target.value) setStart(races[Number(e.target.value)].t); }}>
            <option value="">Any race</option>
            {races.map((r, i) => <option key={`${r.name}${r.d}`} value={i}>{r.name}, {r.d}</option>)}
          </select></label>
          <label className="field">Start time<input type="time" value={start} onChange={(e) => { setStart(e.target.value); setPick(''); }} /></label>
          {ASKS.map(([k, label]) => (
            <label key={k} className="field">{label}<select value={mins[k]} onChange={(e) => setMins({ ...mins, [k]: Number(e.target.value) })}>
              {[0, 15, 30, 45, 60, 75, 90, 120, 150, 180, 240].map((m) => <option key={m} value={m}>{m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`}</option>)}
            </select></label>
          ))}
        </div>
      </section>
      {plan.length > 0 && (
        <section className="card card-pad">
          <ol className="band" style={{ columns: 1 }}>{plan.map((x) => <li key={x.what}><span>{x.what}</span><b>{x.clock}{x.dayBefore ? ', night before' : ''}</b></li>)}</ol>
          <a className="btn" style={{ marginTop: 12 }} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
        </section>
      )}
      <p className="src">Start times are from the organisers and can change. Check your race’s last message before you set the alarm.</p>
    </div>
  );
}
