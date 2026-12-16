'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { weekly } from '@/components/runs/RoadToRace';
import { pace } from '@/lib/runs';

// The same three kinds the strava function counts. Rides and walks only show
// once he has one this year or a goal for them: the page stays about running.
const SPORTS = [
  { k: 'run', name: 'Running', noun: 'runs', types: ['Run', 'VirtualRun', 'TrailRun'] },
  { k: 'ride', name: 'Riding', noun: 'rides', types: ['Ride', 'VirtualRide', 'EBikeRide', 'GravelRide', 'MountainBikeRide', 'EMountainBikeRide'] },
  { k: 'walk', name: 'Walking', noun: 'walks', types: ['Walk', 'Hike'] },
];
const FIELDS = [['week_km', 'km a week'], ['month_km', 'km a month'], ['year_km', 'km a year'], ['week_count', 'times a week']];

// Weeks run Monday to Sunday and months turn over at midnight in India, the
// same as the lines written into Strava.
const IST = 330 * 60000, DAY = 86400000;
const startOf = (unit, now = Date.now()) => {
  const d = new Date(now + IST);
  if (unit === 'year') return Date.UTC(d.getUTCFullYear(), 0, 1) - IST;
  if (unit === 'month') return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) - IST;
  return Math.floor((now + IST + 3 * DAY) / (7 * DAY)) * 7 * DAY - 3 * DAY - IST;
};
const fmt = (n) => Math.round(n).toLocaleString('en-IN');
const WEEKS = 12;

// Weeks in a row with at least one run, counting back from this week. An empty
// current week is not a break yet: it looks back from last week instead.
export function weekStreak(times, now = Date.now()) {
  const week = (t) => Math.floor((t + IST + 3 * DAY) / (7 * DAY));
  const have = new Set(times.map(week));
  let w = week(now);
  if (!have.has(w)) w -= 1;
  let n = 0;
  while (have.has(w)) { n += 1; w -= 1; }
  return n;
}

export default function Goals() {
  const { user, say } = useSession();
  const [conn, setConn] = useState(undefined);
  const [acts, setActs] = useState([]);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !user) { setConn(null); return; }
    const from = new Date(Math.min(startOf('year'), startOf('week') - WEEKS * 7 * DAY)).toISOString();
    const [c, a] = await Promise.all([
      supabase.from('strava_connections').select('revoked, goals').maybeSingle(),
      supabase.from('strava_activities').select('sport_type, distance_m, moving_time_s, started_at').gte('started_at', from).limit(5000),
    ]);
    const live = c.data && !c.data.revoked ? c.data : null;
    setConn(live);
    setActs(a.data ?? []);
    setDraft(live?.goals ?? {});
  }, [user]);
  useEffect(() => { load().catch(() => setConn(null)); }, [load]);
  if (!conn) return null;

  const of = (sport, unit) => acts.filter((a) => sport.types.includes(a.sport_type) && Date.parse(a.started_at) >= startOf(unit));
  const km = (rows) => rows.reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;
  const shown = SPORTS.filter((s) => s.k === 'run' || of(s, 'year').length || Object.keys(draft[s.k] || {}).length);

  const set = (sport, field, value) => {
    const n = Number(value);
    const goals = { ...(draft[sport] || {}) };
    if (value === '' || !(n > 0)) delete goals[field]; else goals[field] = Math.min(Math.round(n), 50000);
    setDraft({ ...draft, [sport]: goals });
  };
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    const clean = Object.fromEntries(Object.entries(draft).filter(([, g]) => Object.keys(g || {}).length));
    const { error } = await supabase.from('strava_connections').update({ goals: clean }).eq('user_id', user.id);
    setBusy(false);
    if (error) { say('Could not save your goals.'); return; }
    setConn({ ...conn, goals: clean });
    setDraft(clean);
    say('Goals saved.');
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
  const top = Math.max(1, ...weeks.map((w) => w.km));

  return (
    <>
    {runs.length > 0 && (
      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="mine-title">
        <h2 id="mine-title">Your running</h2>
        <dl className="road-facts" style={{ margin: '10px 0 14px' }}>
          <div><dt>This week</dt><dd>{km(of(SPORTS[0], 'week')).toFixed(1)} km</dd></div>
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
    <form className="card card-pad form goals" onSubmit={save} style={{ marginBottom: 16 }}>
      <h2>Goals</h2>
      <p className="muted" style={{ margin: '4px 0 10px' }}>Set any you like, counted from your Strava activities. Your progress shows here and, with the switch on, under each activity.</p>
      {shown.map((s) => {
        const g = conn.goals?.[s.k] || {};
        const bars = FIELDS.filter(([f]) => g[f]).map(([f]) => {
          const unit = f.split('_')[0];
          const rows = of(s, unit);
          const done = f === 'week_count' ? rows.length : km(rows);
          const what = f === 'week_count' ? s.noun : 'km';
          const text = done >= g[f] ? `${fmt(done)} ${what} this ${unit} · goal reached` : `${fmt(done)} of ${fmt(g[f])} ${what} this ${unit}`;
          return { f, done, target: g[f], text };
        });
        const year = of(s, 'year');
        return (
          <fieldset key={s.k} className="goal-sport">
            <legend>{s.name} <small className="muted">{year.length ? `${year.length} ${year.length === 1 ? s.noun.slice(0, -1) : s.noun} · ${fmt(km(year))} km this year` : 'nothing yet this year'}</small></legend>
            <div className="goal-fields">
              {FIELDS.map(([f, label]) => (
                <label key={f} className="field">
                  <span>{label}</span>
                  <input type="number" inputMode="numeric" min="1" max="50000" step="1" placeholder="–"
                    value={draft[s.k]?.[f] ?? ''} onChange={(e) => set(s.k, f, e.target.value)} />
                </label>
              ))}
            </div>
            {bars.map((b) => (
              <div key={b.f} className="goal-bar">
                <span>{b.text}</span>
                <i style={{ '--p': `${Math.min(100, (b.done / b.target) * 100)}%` }} />
              </div>
            ))}
          </fieldset>
        );
      })}
      <div className="btn-row"><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Save goals'}</button></div>
    </form>
    </>
  );
}
