'use client';
import { useMemo } from 'react';
import { km, timeOf, dayKey, dayLabel } from '@/lib/runs';
import Icon from '@/components/ui/Icon';

function Tags({ r }) {
  return (
    <span className="run-tags">
      {r.kind === 'shakeout' && <span className="dist shake">Shakeout</span>}
      {r.kind === 'breakfast' && <span className="dist shake">Breakfast</span>}
      {r.kind === 'birthday' && <span className="dist bday">Birthday</span>}
      {r.kind === 'ride' && <span className="dist ride">Ride</span>}
      {r.distance_km != null && <span className="dist">{km(r.distance_km)}</span>}
      {r.repeats_weekly && <span className="dist"><Icon name="repeat" size={11} />Weekly</span>}
    </span>
  );
}

function RunRow({ r, onOpen, i }) {
  const where = [r.meeting_point, r.city].filter(Boolean).join(' · ');
  return (
    <button className="run" style={{ '--i': i }} onClick={() => onOpen(r.id)}>
      <span className="run-time">{timeOf(r.at)}</span>
      <span className="run-main">
        <span className="run-title">{r.title}{r.visibility === 'private' && <Icon name="lock" size={13} className="run-lock" />}</span>
        {where && <span className="row-sub">{where}</span>}
        {r.hosted_by && <span className="row-sub by">Hosted by {r.hosted_by}</span>}
        <Tags r={r} />
      </span>
      <span className="run-side">
        {r.hosting ? <span className="reg reg-opens">Yours</span> : r.joined_by_me ? <span className="reg reg-open">Going</span> : null}
        {r.visibility !== 'private' && r.joined > 0 && <small>{r.joined} joined</small>}
        {r.visibility !== 'private' && r.volunteers > 0 && <small>{r.volunteers} helping</small>}
      </span>
    </button>
  );
}

export default function RunList({ rows, onOpen, empty }) {
  const days = useMemo(() => {
    const m = new Map();
    for (const r of rows) { const k = dayKey(r.at); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
    return [...m.entries()];
  }, [rows]);
  if (!rows.length) return <div className="empty-state">{empty}</div>;
  let i = 0; // the place in the whole list, for the stagger
  return days.map(([k, list]) => (
    <section key={k} aria-label={dayLabel(list[0].at)}>
      <h3 className="month-head">{dayLabel(list[0].at)}</h3>
      {list.map((r) => <RunRow key={r.id} r={r} onOpen={onOpen} i={i++} />)}
    </section>
  ));
}
