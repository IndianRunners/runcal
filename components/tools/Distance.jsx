'use client';
import { useState } from 'react';

export const RACES = [['5K', 5], ['10K', 10], ['Half', 21.0975], ['Marathon', 42.195]];

// The usual race distances, or any other in kilometres.
export default function Distance({ km, onChange }) {
  const [text, setText] = useState('');
  return (
    <div className="picks">
      {RACES.map(([name, k]) => <button key={name} type="button" className={!text && km === k ? 'on' : ''} aria-pressed={!text && km === k} onClick={() => { setText(''); onChange(k); }}>{name}</button>)}
      <label className="field other-km"><input inputMode="decimal" placeholder="Other km" aria-label="Another distance in kilometres" value={text}
        onChange={(e) => { const v = e.target.value; setText(v); const k = Number(v); if (k >= 0.1 && k <= 500) onChange(k); }} /></label>
    </div>
  );
}
