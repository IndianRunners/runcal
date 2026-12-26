'use client';
// Races this Saturday and Sunday, then the next few. Worked out on the visitor's day, not the build's.
import Link from 'next/link';
import { RaceRow } from '@/components/calendar/Calendar';
import { useToday } from '@/components/calendar/RegBadge';
import { weekendOf, shortDate, monthKey, monthName } from '@/lib/dates';

const List = ({ title, rows, buildDay }) => (
  <section className="card cal static" style={{ marginBottom: 16 }}>
    <h2 className="month-head">{title}</h2>
    <div className="list">{rows.map((r) => <RaceRow key={r.slug} r={r} buildDay={buildDay} />)}</div>
  </section>
);

export default function Weekend({ rows, buildDay }) {
  const today = useToday(buildDay);
  const [sat, sun] = weekendOf(today);
  const now = rows.filter((r) => r.date >= today && r.date >= sat && r.date <= sun);
  const later = rows.filter((r) => r.date > sun).slice(0, 8);
  const months = [...new Set(later.map((r) => monthKey(r.date)))];
  return (
    <>
      <header className="page-head">
        <h1>Races this weekend</h1>
        <p>{shortDate(sat)} and {shortDate(sun)}. <Link href="/races/" style={{ textDecoration: 'underline' }}>See every race</Link> or <Link href="/runs/" style={{ textDecoration: 'underline' }}>join a group run</Link>.</p>
      </header>
      {now.length ? <List title="This weekend" rows={now} buildDay={buildDay} /> : <p className="note" style={{ marginBottom: 16 }}>No race on RunCal this weekend. Here is what is next.</p>}
      {months.map((k) => <List key={k} title={`Next, in ${monthName(k)}`} rows={later.filter((r) => monthKey(r.date) === k)} buildDay={buildDay} />)}
    </>
  );
}
