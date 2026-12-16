'use client';
// The embeddable calendar. Rendered inside an iframe on other sites; every link
// opens RunCal in a new tab, and the footer is the backlink.
import { useEffect, useRef } from 'react';
import { useSearchParams } from 'next/navigation';
import { parts, shortDate } from '@/lib/dates';
import RegBadge, { useToday } from '@/components/calendar/RegBadge';

const SITE = 'https://runcal.link';

export default function Widget({ rows, buildDay }) {
  const q = useSearchParams();
  const city = q.get('city');
  const dist = q.get('distance');
  const limit = Math.min(Number(q.get('limit')) || 8, 30);
  const today = useToday(buildDay);
  const list = rows.filter((r) => (!r.date || r.date >= today) && (!city || r.citySlug === city) && (!dist || r.buckets.includes(dist))).slice(0, limit);
  const utm = '?utm_source=widget';
  // Tell the page this sits in how tall the list is, so the frame shows all of
  // it and no empty space under a short one.
  const box = useRef(null);
  useEffect(() => {
    if (window.parent === window || !box.current) return undefined;
    const tell = () => window.parent.postMessage({ runcal: 'height', h: box.current.getBoundingClientRect().height }, '*');
    tell();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const watch = new ResizeObserver(tell);
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);
  return (
    <div className="embed embed-body" ref={box}>
      {list.length === 0 && <p className="muted" style={{ padding: 14 }}>No upcoming races.</p>}
      {list.map((r) => {
        const p = r.date ? parts(r.date) : null;
        return (
          <div key={r.slug} className="row">
            <div className={`row-date${p ? '' : ' tba'}`}>{p ? <><span className="d">{p.day}</span><span className="w">{p.mon}</span></> : <span className="w">TBA</span>}</div>
            <div className="row-main">
              <a className="row-name stretch" href={`${SITE}/race/${r.slug}/${utm}`} target="_blank" rel="noopener">{r.name}</a>
              <span className="row-sub">{r.city} · {r.distances.join(', ') || (r.date ? shortDate(r.date) : 'Date to be announced')}</span>
            </div>
            <span className="row-reg"><RegBadge ed={r} buildDay={buildDay} /></span>
          </div>
        );
      })}
      <div className="embed-foot">
        <span>Race calendar by <a href={`${SITE}/${utm}`} target="_blank" rel="noopener">RunCal</a></span>
        <a href={`${SITE}/${utm}`} target="_blank" rel="noopener">All races</a>
      </div>
    </div>
  );
}
