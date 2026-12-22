'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { weekly } from '@/components/runs/RoadToRace';
import { pace } from '@/lib/runs';
import { startOfIST, todayIST } from '@/lib/dates';
import Training from '@/components/account/Training';
import { GEAR_KEY } from '@/components/runs/Strava';
import { RUN_TYPES, weekStreak } from '@/lib/plan';

// The same three kinds the strava function counts. Rides and walks only show
// once he has one this year or a goal for them: the page stays about running.
const SPORTS = [
  { k: 'run', name: 'Running', noun: 'runs', types: RUN_TYPES },
  { k: 'ride', name: 'Riding', noun: 'rides', types: ['Ride', 'VirtualRide', 'EBikeRide', 'GravelRide', 'MountainBikeRide', 'EMountainBikeRide'] },
  { k: 'walk', name: 'Walking', noun: 'walks', types: ['Walk', 'Hike'] },
  { k: 'swim', name: 'Swimming', noun: 'swims', types: ['Swim'] },
];
const FIELDS = [['week_km', 'Week'], ['month_km', 'Month'], ['quarter_km', 'Quarter'], ['year_km', 'Year'], ['week_h', 'Hours a week'], ['week_count', 'Times a week']];
const UNITS = ['week', 'month', 'quarter', 'year'];
// Tap a number, no typing. A saved value that is not one of these still shows, picked.
const PRESETS = {
  run: { week_km: [10, 20, 30, 40, 50, 70], month_km: [50, 100, 150, 200, 300], quarter_km: [150, 300, 450, 600, 900], year_km: [500, 1000, 1500, 2000, 3000], week_h: [3, 4, 5, 6, 8], week_count: [2, 3, 4, 5, 6] },
  ride: { week_km: [50, 100, 150, 250, 400], month_km: [200, 400, 600, 1000, 1500], quarter_km: [600, 1200, 2000, 3000], year_km: [2000, 4000, 6000, 10000], week_h: [3, 5, 8, 10, 12], week_count: [2, 3, 4, 5] },
  walk: { week_km: [10, 20, 35, 50], month_km: [40, 80, 150, 250], quarter_km: [120, 250, 450, 750], year_km: [500, 1000, 1500, 2000], week_h: [2, 3, 5, 7], week_count: [3, 5, 7] },
  swim: { week_km: [2, 4, 6, 8, 10], month_km: [8, 15, 25, 40], quarter_km: [25, 50, 75, 100], year_km: [100, 200, 300, 400], week_h: [1, 2, 3, 4, 5], week_count: [1, 2, 3, 4, 5] },
};

// Weeks run Monday to Sunday and months turn over at midnight in India, the
// same as the lines written into Strava.
const DAY = 86400000;
const startOf = startOfIST;
const fmt = (n) => Math.round(n).toLocaleString('en-IN');
const WEEKS = 12;

// The account page's one read of his activities, shared by the hello card and
// these cards: the last 366 days covers this year and the 16 weeks of bars.
// Reused for a few seconds only, so moving between pages never shows old runs.
let shared = null;
export function myActivities(userId) {
  if (shared?.userId !== userId || Date.now() - shared.at > 10000) {
    const from = new Date(Date.now() - 366 * DAY).toISOString();
    shared = { userId, at: Date.now(), p: supabase.from('runner_activities').select('sport_type, distance_m, moving_time_s, started_at, elevation_m').gte('started_at', from).limit(5000).then((r) => r.data ?? []) };
  }
  return shared.p;
}

export default function Goals({ ahead }) {
  const { user, say } = useSession();
  const [conn, setConn] = useState(undefined);
  const [acts, setActs] = useState([]);
  const [busy, setBusy] = useState(false);
  const [period, setPeriod] = useState({ run: 'month_km', ride: 'month_km', walk: 'week_km', swim: 'week_km' });
  const [unitOf, setUnitOf] = useState('km'); // the mileage table in km or hours
  const [more, setMore] = useState(false); // sports they have not done this year, shown on ask

  const load = useCallback(async () => {
    if (!supabase || !user) { setConn(null); return; }
    const [c, a] = await Promise.all([
      supabase.from('strava_connections').select('revoked, goals, prefs, scope, gear, gear_limits').maybeSingle(),
      myActivities(user.id),
    ]);
    const live = c.data && !c.data.revoked ? c.data : null;
    try { localStorage.setItem(GEAR_KEY, live?.prefs?.gear === true ? '1' : '0'); } catch {}
    setConn(live);
    setActs(a);
  }, [user]);
  useEffect(() => { load().catch(() => setConn(null)); }, [load]);
  if (!conn) return null;

  const of = (sport, unit) => acts.filter((a) => sport.types.includes(a.sport_type) && Date.parse(a.started_at) >= startOf(unit));
  const km = (rows) => rows.reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;
  const hours = (rows) => rows.reduce((s, a) => s + Number(a.moving_time_s || 0), 0) / 3600;
  const active = SPORTS.filter((s) => acts.some((a) => s.types.includes(a.sport_type)));

  // One tap saves: the same number again clears it.
  const pick = async (sport, field, value) => {
    const goals = { ...(conn.goals || {}) };
    const g = { ...(goals[sport] || {}) };
    if (!value || g[field] === value) delete g[field]; else g[field] = value;
    if (Object.keys(g).length) goals[sport] = g; else delete goals[sport];
    setBusy(true);
    setConn({ ...conn, goals }); // shows at once; put back if the save fails
    const { data, error } = await supabase.from('strava_connections').update({ goals }).eq('user_id', user.id).select('user_id');
    setBusy(false);
    if (error || !data?.length) { setConn(conn); say(error ? 'Could not save that goal.' : 'Strava is no longer connected. Reload the page.'); }
  };

  // Running at a glance: only numbers from his own runs, nothing projected.
  const runs = acts.filter((a) => SPORTS[0].types.includes(a.sport_type));
  const year = of(SPORTS[0], 'year');
  const longest = year.reduce((m, a) => Math.max(m, Number(a.distance_m || 0)), 0);
  // Faster than 2:30 /km is a GPS glitch, not a run.
  const paces = year.filter((a) => a.distance_m >= 5000 && a.moving_time_s > 0).map((a) => a.moving_time_s / (a.distance_m / 1000)).filter((p) => p >= 150);
  const best = paces.length ? Math.round(Math.min(...paces)) : null;
  const streak = weekStreak(runs.map((a) => Date.parse(a.started_at)));
  const weeks = weekly(runs, new Date(startOf('week') - (WEEKS - 1) * 7 * DAY).toISOString());
  // Today and the six days before it: it never drops to nothing on a Monday.
  const weekAgo = Date.parse(`${todayIST()}T00:00:00+05:30`) - 6 * DAY;
  const top = Math.max(1, ...weeks.map((w) => w.km));

  return (
    <>
    {runs.length > 0 && (
      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="mine-title">
        <h2 id="mine-title">Your running</h2>
        <dl className="road-facts" style={{ margin: '10px 0 14px' }}>
          <div><dt>Last 7 days</dt><dd>{km(runs.filter((a) => Date.parse(a.started_at) >= weekAgo)).toFixed(1)} km</dd></div>
          <div><dt>This month</dt><dd>{km(of(SPORTS[0], 'month')).toFixed(1)} km</dd></div>
          <div><dt>This year</dt><dd>{fmt(km(year))} km · {year.length} {year.length === 1 ? 'run' : 'runs'}</dd></div>
          <div><dt>Streak</dt><dd>{streak ? `${streak} ${streak === 1 ? 'week' : 'weeks'}` : '—'}</dd></div>
          <div><dt>Longest this year</dt><dd>{longest ? `${(longest / 1000).toFixed(1)} km` : '—'}</dd></div>
          <div><dt>Best pace, 5K or more</dt><dd>{best ? `${pace(best)} /km` : '—'}</dd></div>
        </dl>
        <div className="road-bars" role="img" aria-label={`Kilometres run each week, last ${WEEKS} weeks`}>
          {weeks.map((w) => (
            <span key={w.at} className="road-bar" title={`${w.km.toFixed(1)} km`}>
              <i style={{ height: `${Math.max(2, (w.km / top) * 100)}%` }} data-empty={w.km === 0 ? '1' : '0'} />
            </span>
          ))}
        </div>
        <p className="road-note muted">Your runs from Strava, one bar per week, this week on the right.</p>
      </section>
    )}
    <Training acts={acts} conn={conn} setConn={setConn} ahead={ahead} />
    {active.length > 0 && (
      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="miles-title">
        <h2 id="miles-title">Mileage</h2>
        <p className="muted" style={{ margin: '4px 0 6px' }}>This week, month, quarter and year, in India time.</p>
        <div className="chips" role="radiogroup" aria-label="Show distance or time" style={{ marginBottom: 6 }}>
          {[['km', 'Kilometres'], ['h', 'Hours']].map(([v, label]) => (
            <button key={v} type="button" role="radio" aria-checked={unitOf === v} className={unitOf === v ? 'on' : ''} onClick={() => setUnitOf(v)}>{label}</button>
          ))}
        </div>
        <div className="tbl-wrap">
          <table className="miles">
            <thead><tr><td />{UNITS.map((u) => <th key={u} scope="col">{u[0].toUpperCase() + u.slice(1)}</th>)}</tr></thead>
            <tbody>
              {active.map((s) => (
                <tr key={s.k}><th scope="row">{s.name}</th>{UNITS.map((u) => <td key={u}>{unitOf === 'km' ? `${fmt(km(of(s, u)))} km` : `${hours(of(s, u)).toFixed(1)} h`}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    )}
    <section className="card card-pad goals" style={{ marginBottom: 16 }} aria-labelledby="goals-title">
      <h2 id="goals-title">Goals</h2>
      <p className="muted" style={{ margin: '4px 0 10px' }}>Tap to set, tap again to clear. Counted from your Strava activities, and shown under each one with the goal switch on.</p>
      {SPORTS.filter((s) => more || s.k === 'run' || acts.some((a) => s.types.includes(a.sport_type)) || Object.keys(conn.goals?.[s.k] || {}).length).map((s) => {
        const g = conn.goals?.[s.k] || {};
        const bars = FIELDS.filter(([f]) => g[f]).map(([f]) => {
          const unit = f === 'week_count' || f === 'week_h' ? 'week' : f.split('_')[0];
          const rows = of(s, unit);
          const done = f === 'week_count' ? rows.length : f === 'week_h' ? hours(rows) : km(rows);
          const what = f === 'week_count' ? s.noun : f === 'week_h' ? 'h' : 'km';
          const say = f === 'week_h' ? (n) => n.toFixed(1).replace(/\.0$/, '') : fmt;
          const text = done >= g[f] ? `${say(done)} ${what} this ${unit} · goal reached` : `${say(done)} of ${fmt(g[f])} ${what} this ${unit}`;
          return { f, done, target: g[f], text };
        });
        const field = period[s.k];
        const options = [...new Set([...PRESETS[s.k][field], ...(g[field] ? [g[field]] : [])])].sort((a, b) => a - b);
        const year = of(s, 'year');
        const body = (
          <>
            <div className="chips" role="tablist" aria-label={`${s.name} goal period`}>
              {FIELDS.map(([f, label]) => (
                <button key={f} type="button" role="tab" aria-selected={field === f} className={field === f ? 'on' : ''}
                  onClick={() => setPeriod({ ...period, [s.k]: f })}>{label}{g[f] ? ' •' : ''}</button>
              ))}
            </div>
            <div className="chips" role="radiogroup" aria-label={`${s.name}, ${field === 'week_count' ? 'times a week' : field === 'week_h' ? 'hours a week' : `km a ${field.split('_')[0]}`}`}>
              {options.map((v) => (
                <button key={v} type="button" role="radio" aria-checked={g[field] === v} className={g[field] === v ? 'on' : ''}
                  disabled={busy} onClick={() => pick(s.k, field, v)}>{field === 'week_count' ? `${v}×` : field === 'week_h' ? `${v} h` : `${fmt(v)} km`}</button>
              ))}
            </div>
            {bars.map((b) => (
              <div key={b.f} className="goal-bar">
                <span>{b.text}</span>
                <i style={{ '--p': `${Math.min(100, (b.done / b.target) * 100)}%` }} />
              </div>
            ))}
          </>
        );
        const summary = <>{s.name} <small className="muted">{year.length ? `${year.length} ${year.length === 1 ? s.noun.slice(0, -1) : s.noun} · ${fmt(km(year))} km this year` : 'nothing yet this year'}</small></>;
        // Running is the page; rides, walks and swims fold away until opened.
        return s.k === 'run'
          ? <div key={s.k} className="goal-sport"><h3>{summary}</h3>{body}</div>
          : <details key={s.k} className="goal-sport" open={Object.keys(g).length > 0 || undefined}><summary>{summary}</summary>{body}</details>;
      })}
      {!more && SPORTS.some((s) => s.k !== 'run' && !acts.some((a) => s.types.includes(a.sport_type)) && !Object.keys(conn.goals?.[s.k] || {}).length) && (
        <button type="button" className="btn ghost small" style={{ marginTop: 8 }} onClick={() => setMore(true)}>+ Another sport</button>
      )}
    </section>
    </>
  );
}
