'use client';
// Base, build, peak and taper laid over the weeks before race day, for athletes
// who said they train for triathlon or duathlon. The phases are a typical plan
// of the length he picked; what sits in each is what he actually did. It
// reports and does not prescribe.
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { medDate, istDay, todayIST } from '@/lib/dates';
import { RUN_TYPES } from '@/lib/plan';

const DAY = 86400000, WEEK = 7 * DAY;
const SPORT = { run: RUN_TYPES, ride: ['Ride', 'VirtualRide', 'EBikeRide', 'GravelRide', 'MountainBikeRide', 'EMountainBikeRide'], swim: ['Swim'] };

// Weeks in each phase of an N-week build: the taper and peak are short and
// fixed, the rest split between base and build.
export function phases(weeks) {
  const taper = weeks >= 20 ? 3 : 2;
  const peak = weeks >= 16 ? 3 : 2;
  const build = Math.round((weeks - taper - peak) / 2);
  return [['Base', weeks - taper - peak - build], ['Build', build], ['Peak', peak], ['Taper', taper]];
}

export default function BuildTimeline({ date }) {
  const [state, setState] = useState(null);
  useEffect(() => {
    let live = true;
    (async () => {
      const { data: conn } = await supabase.from('strava_connections').select('revoked, prefs').maybeSingle();
      if (!conn || conn.revoked || conn.prefs?.multisport !== true) return;
      const n = conn.prefs?.plan_weeks || 20;
      const race = Date.parse(`${date}T00:00:00+05:30`);
      const start = race - n * WEEK;
      const { data } = await supabase.from('runner_activities').select('sport_type, started_at, distance_m, moving_time_s')
        .in('sport_type', [...SPORT.run, ...SPORT.ride, ...SPORT.swim]).gte('started_at', new Date(start).toISOString()).lt('started_at', new Date(race).toISOString()).limit(3000);
      if (live) setState({ n, start, acts: data || [] });
    })().catch(() => {});
    return () => { live = false; };
  }, [date]);
  if (!state || !date || date < todayIST()) return null;

  const { n, start, acts } = state;
  const now = Date.now();
  let at = start;
  const rows = phases(n).map(([name, w]) => {
    const from = at, to = at + w * WEEK;
    at = to;
    const mine = acts.filter((a) => { const t = Date.parse(a.started_at); return t >= from && t < to; });
    const h = (k) => mine.filter((a) => SPORT[k].includes(a.sport_type)).reduce((s, a) => s + Number(a.moving_time_s || 0), 0) / 3600;
    const longest = (k) => mine.filter((a) => SPORT[k].includes(a.sport_type)).reduce((m, a) => Math.max(m, Number(a.distance_m || 0)), 0) / 1000;
    return { name, w, from, to, here: now >= from && now < to, done: now >= to, hours: { swim: h('swim'), ride: h('ride'), run: h('run') }, longRide: longest('ride'), longRun: longest('run') };
  });
  const cur = rows.find((r) => r.here);
  const weekIn = cur ? Math.floor((now - cur.from) / WEEK) + 1 : 0;
  const fmt = (x) => x.toFixed(1).replace(/\.0$/, '');
  return (
    <div className="build" aria-label="Your build to race day">
      <h3>Your {n}-week build</h3>
      <p className="muted" style={{ margin: '2px 0 8px' }}>
        {now < start ? `A typical ${n}-week plan would start on ${medDate(istDay(new Date(start).toISOString()))}.`
          : cur ? `You are in ${cur.name.toLowerCase()}, week ${weekIn} of ${cur.w}, in a typical ${n}-week plan.` : ''}
      </p>
      <div className="build-strip">
        {rows.map((r) => (
          <span key={r.name} style={{ flexGrow: r.w }} data-here={r.here ? '1' : undefined} data-done={r.done ? '1' : undefined}>
            {r.name}<small>{r.w} wk</small>
            {r.here && <b className="build-you" style={{ left: `${((now - r.from) / (r.to - r.from)) * 100}%` }} aria-hidden="true" />}
          </span>
        ))}
      </div>
      <div className="tbl-wrap">
        <table className="miles build-tbl">
          <thead><tr><td />{rows.map((r) => <th key={r.name} scope="col">{r.name}</th>)}</tr></thead>
          <tbody>
            <tr><th scope="row">🏊 Swim</th>{rows.map((r) => <td key={r.name}>{r.from > now ? '' : `${fmt(r.hours.swim)} h`}</td>)}</tr>
            <tr><th scope="row">🚴 Bike</th>{rows.map((r) => <td key={r.name}>{r.from > now ? '' : `${fmt(r.hours.ride)} h`}</td>)}</tr>
            <tr><th scope="row">🏃 Run</th>{rows.map((r) => <td key={r.name}>{r.from > now ? '' : `${fmt(r.hours.run)} h`}</td>)}</tr>
            <tr><th scope="row">Longest ride</th>{rows.map((r) => <td key={r.name}>{r.from > now || !r.longRide ? '' : `${Math.round(r.longRide)} km`}</td>)}</tr>
            <tr><th scope="row">Longest run</th>{rows.map((r) => <td key={r.name}>{r.from > now || !r.longRun ? '' : `${fmt(r.longRun)} km`}</td>)}</tr>
          </tbody>
        </table>
      </div>
      <p className="road-note muted">Phases from a typical plan of the length you picked in your account. What is in them is what you did.</p>
    </div>
  );
}
