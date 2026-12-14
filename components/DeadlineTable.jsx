'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { medDate, regState, shortDate } from '@/lib/dates';
import { useToday } from './RegBadge';
import FollowButton from './FollowButton';

export default function DeadlineTable({ rows, buildDay }) {
  const today = useToday(buildDay);
  const { live, unknown, closed } = useMemo(() => {
    const withState = rows.map((r) => ({ r, s: regState(r, today) }));
    return {
      live: withState.filter(({ s }) => ['open', 'closing', 'opens'].includes(s.kind) && s.date).sort((a, b) => a.s.date.localeCompare(b.s.date)),
      unknown: withState.filter(({ s }) => s.kind === 'unknown' || (s.kind === 'open' && !s.date)),
      closed: withState.filter(({ s }) => s.kind === 'closed'),
    };
  }, [rows, today]);

  const Table = ({ items, empty }) => (
    <section className="card" style={{ marginBottom: 16 }}>
      <div className="tbl-wrap">
        <table className="tbl dl-table dl-deadlines">
          <thead><tr><th>Race</th><th>Status</th><th>Entries close</th><th>Race day</th><th className="act"><span className="sr">Remind</span></th></tr></thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={5} className="muted">{empty}</td></tr>}
            {items.map(({ r, s }) => (
              <tr key={r.slug}>
                <td><Link href={`/race/${r.slug}/`}>{r.name}</Link><small>{r.city}</small></td>
                <td>{s.label ? <span className={`reg reg-${s.kind}`}>{s.label}</span> : <span className="muted">Not published</span>}</td>
                <td>{r.registration_closes ? medDate(r.registration_closes) : '—'}</td>
                <td>{shortDate(r.date)}</td>
                <td className="act"><FollowButton compact raceId={r.raceId} name={r.name} closes={r.registration_closes} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  return (
    <>
      <h2 className="sec">Open and opening</h2>
      <Table items={live} empty="No published registration windows right now." />
      <h2 className="sec">Dates not published yet</h2>
      <Table items={unknown} empty="None." />
      {closed.length > 0 && <><h2 className="sec">Closed</h2><Table items={closed} empty="" /></>}
    </>
  );
}
