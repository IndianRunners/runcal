'use client';
import { useState } from 'react';

export default function Lingo({ groups, slug }) {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  // A word that matches by name comes before one that only mentions it.
  const hits = t && groups.flatMap((g) => g.words).filter((x) => `${x.w} ${x.m}`.toLowerCase().includes(t))
    .sort((a, b) => b.w.toLowerCase().includes(t) - a.w.toLowerCase().includes(t));
  const list = (l) => <dl className="lingo">{l.map((x) => <div key={x.w} id={slug[x.w]}><dt>{x.w}</dt><dd>{x.m}</dd></div>)}</dl>;
  return (
    <div className="tool">
      <label className="field">Find a word<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="taper, DNF, bus" /></label>
      <section className="card card-pad browse words">
        {!t ? groups.map((g) => <details key={g.group}><summary>{g.group}</summary>{list(g.words)}</details>)
          : hits.length ? list(hits) : <p className="muted" role="status">No such word here yet.</p>}
      </section>
    </div>
  );
}
