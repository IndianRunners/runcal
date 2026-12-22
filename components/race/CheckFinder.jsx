'use client';
// The races on /checklist/: type to narrow, tap one to open its checklist in place.
// /checklist/#race-slug arrives with that race open, #live with only the races family can follow live.
import { useEffect, useState } from 'react';
import Icon from '@/components/ui/Icon';

export default function CheckFinder({ rows }) {
  const [q, setQ] = useState('');
  const [live, setLive] = useState(false);
  useEffect(() => {
    if (window.location.hash === '#live') { setLive(true); return; }
    const el = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    if (el?.tagName === 'DETAILS') { el.open = true; el.scrollIntoView(); }
  }, []);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hit = (r) => (!live || r.live) && words.every((w) => `${r.name} ${r.city}`.toLowerCase().includes(w));
  return (
    <>
      <div className="check-tools">
      <label className="search"><Icon name="search" /><input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Race or city" aria-label="Find a race" /></label>
      <button type="button" className={`btn${live ? ' on' : ''}`} aria-pressed={live} onClick={() => setLive(!live)}><Icon name="pin" />Live tracking</button>
      </div>
      <div className="card check-list">
        {rows.map((r) => (
          <details key={r.slug} id={r.slug} name="race" hidden={!hit(r)}>
            <summary><span><b>{r.name}</b><small>{r.city} · {r.when}</small></span><small className="check-n">{r.found} of {r.of} found</small></summary>
            <div className="checklist">{r.body}</div>
          </details>
        ))}
        {!rows.some(hit) && <p className="muted card-pad" role="status">No race by that name here.</p>}
      </div>
    </>
  );
}
