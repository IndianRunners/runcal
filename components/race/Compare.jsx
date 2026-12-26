'use client';
// Two or three races side by side. The picks live in the address: /compare/?races=a,b
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useToday } from '@/components/calendar/RegBadge';
import { longDate, inDays, daysBetween, regState } from '@/lib/dates';

const times = (r, by) => r.distances.filter((d) => by[d]).map((d) => <span key={d} className="cmp-line">{d}: {by[d]}</span>);

export default function Compare({ races, buildDay }) {
  const [picks, setPicks] = useState(['', '']);
  const today = useToday(buildDay);
  const bySlug = (s) => races.find((r) => r.slug === s);

  useEffect(() => {
    const asked = (new URLSearchParams(window.location.search).get('races') || '').split(',');
    const real = [...new Set(asked)].filter((s) => races.some((r) => r.slug === s)).slice(0, 3);
    if (real.length) setPicks(real.length < 2 ? [real[0], ''] : real);
  }, [races]);

  const save = (next) => {
    setPicks(next);
    const on = next.filter(Boolean).join(',');
    window.history.replaceState(null, '', on ? `?races=${on}` : window.location.pathname);
  };
  const chosen = picks.map(bySlug).filter(Boolean);
  const lines = [
    ['Race day', (r) => r.date && <>{longDate(r.date)}<small>{r.date === today ? 'today' : inDays(daysBetween(today, r.date))}{r.provisional ? ', provisional' : ''}</small></>],
    ['Where', (r) => <>{r.city}, {r.state}{r.venue && <small>{r.venue}</small>}</>],
    ['Distances', (r) => r.distances.join(', ')],
    ['Start', (r) => times(r, r.starts)],
    ['Cut-off', (r) => times(r, r.cutoffs)],
    ['Entries', (r) => regState(r, today).label],
    ['Certified', (r) => r.cert],
    // Only the lines at least one picked race has something for.
    ...[...new Map(chosen.flatMap((r) => r.found.map((f) => [f.key, f.label])))].map(([key, label]) => [label, (r) => {
      const f = r.found.find((x) => x.key === key);
      return f && <>{f.note}{f.old && <small>from the {f.old} race</small>}</>;
    }]),
  ];
  const empty = (v) => !v || (Array.isArray(v) && !v.length);

  return (
    <>
      <div className="cmp-picks">
        {picks.map((s, i) => (
          <select key={i} className="select" value={s} aria-label={`Race ${i + 1}`} onChange={(e) => save(picks.map((x, n) => (n === i ? e.target.value : x)))}>
            <option value="">Pick a race</option>
            {races.map((r) => <option key={r.slug} value={r.slug} disabled={r.slug !== s && picks.includes(r.slug)}>{r.name}</option>)}
          </select>
        ))}
        {picks.length === 2
          ? <button type="button" className="btn" disabled={chosen.length < 2} onClick={() => setPicks([...picks, ''])}>Add a third</button>
          : <button type="button" className="btn" onClick={() => save(picks.slice(0, 2))}>Remove the third</button>}
      </div>
      {chosen.length > 0 && (
        <section className="card tbl-wrap" tabIndex={0} aria-label="Comparison">
          <table className="tbl cmp">
            <thead><tr><td />{chosen.map((r) => <th key={r.slug} scope="col"><Link href={`/race/${r.slug}/`}>{r.name}</Link></th>)}</tr></thead>
            <tbody>
              {lines.map(([label, of]) => (
                <tr key={label}><th scope="row">{label}</th>{chosen.map((r) => { const v = of(r); return <td key={r.slug}>{empty(v) ? <span className="muted">Not found</span> : v}</td>; })}</tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
      {chosen.length > 0 && <p className="src">“Not found” means we could not find it published, not that the race does not have it. Sources are on each race page.</p>}
    </>
  );
}
