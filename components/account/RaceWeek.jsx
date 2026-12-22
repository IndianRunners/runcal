'use client';
import Link from 'next/link';
import { Countdown, PaceCalc } from '@/components/race/RaceLive';
import Conditions from '@/components/race/Conditions';
import { daysBetween } from '@/lib/dates';

// The week before a race they are going to: the clock, race morning's weather and
// their finish time, on one page. Only what the race page already knows.
export default function RaceWeek({ going, today, buildDay }) {
  const r = going.find((x) => x.week && x.date && daysBetween(today, x.date) >= 0 && daysBetween(today, x.date) <= 7);
  if (!r) return null;
  return (
    <>
      <section className="card card-pad race-week" style={{ marginBottom: 16 }}>
        <h2>Race week · <Link href={`/race/${r.slug}/`}>{r.name}</Link></h2>
        <Countdown date={r.date} buildDay={buildDay} startTimes={r.week.start_times} />
        <p className="small" style={{ marginTop: 10 }}><Link href="/connect/">Set up your contact code</Link> for the runners you meet. It works with no signal.</p>
      </section>
      <Conditions city={r.city} coords={r.week.coords} date={r.date} startTimes={r.week.start_times} />
      {r.week.distances?.length > 0 && <PaceCalc distances={r.week.distances} cutoffs={r.week.cutoffs} />}
    </>
  );
}
