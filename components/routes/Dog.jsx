'use client';
import { useEffect, useMemo, useState } from 'react';
import { dogOf } from '@/lib/dog';
import { kindOf } from '@/lib/wrap';
import Pup from '@/components/ui/Pup';

const NAME_KEY = 'runcal:dog';
const TINT = { blue: '#3b7dd8', green: '#2f9e6b', gold: '#e0a526' };

// Your running dog. It only knows what your runs and walks tell it.
export default function Dog({ acts }) {
  const d = useMemo(() => dogOf(acts), [acts]);
  const [name, setName] = useState('Sheru');
  const [hearts, setHearts] = useState([]);
  useEffect(() => { try { setName(localStorage.getItem(NAME_KEY) || 'Sheru'); } catch {} }, []);
  const rename = (v) => { setName(v); try { localStorage.setItem(NAME_KEY, v.trim()); } catch {} };
  const pet = () => { const id = Date.now() + Math.random(); setHearts((h) => [...h.slice(-7), { id, x: Math.random() * 50 - 25 }]); };
  const n = name.trim() || 'Sheru', km = Number(d.last?.distance_m || 0) / 1000;
  const noun = d.last && kindOf(d.last.sport_type) === 'walk' ? 'walk' : 'run';
  const says = {
    running: `${km >= 0.1 ? `${km.toFixed(1)} km today.` : `A ${noun} today.`} ${n} wants to go again.`,
    ready: `Last ${noun} ${d.days === 1 ? 'yesterday' : `${d.days} days ago`}. ${n} is up and ready.`,
    waiting: `${d.days} days since your last ${noun}. ${n} is looking at your shoes.`,
    asleep: d.days === null ? `${n} is asleep until your first run or walk.` : `${d.days} days since your last ${noun}. ${n} fell asleep by the door.`,
  }[d.mood];
  const band = d.collar ? TINT[d.collar[1]] : 'var(--accent)';
  return (
    <section className="card card-pad dog" aria-label="Your running dog">
      <button type="button" className="dog-pet" onClick={pet} aria-label={`Pet ${n}`}>
        <Pup mood={d.mood} band={band} />
        {hearts.map((h) => <i key={h.id} style={{ '--x': `${h.x}px` }} aria-hidden="true">♥</i>)}
      </button>
      <div className="dog-side">
        <label className="dog-name"><span className="sr">Your dog’s name</span><input value={name} maxLength={16} spellCheck="false" onChange={(e) => rename(e.target.value)} onBlur={() => rename(n)} /></label>
        <p>{says}</p>
        <p className="muted small">{Math.floor(d.km).toLocaleString('en-IN')} km on foot this year{d.collar && ` · ${d.collar[1]} collar`}{d.next && ` · ${d.next[1]} collar at ${d.next[0].toLocaleString('en-IN')} km`}</p>
      </div>
    </section>
  );
}
