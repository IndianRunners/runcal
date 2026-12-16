'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';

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

export default function Goals() {
  const { user, say } = useSession();
  const [conn, setConn] = useState(undefined);
  const [acts, setActs] = useState([]);
  const [draft, setDraft] = useState({});
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !user) { setConn(null); return; }
    const from = new Date(Math.min(startOf('year'), startOf('week'))).toISOString();
    const [c, a] = await Promise.all([
      supabase.from('strava_connections').select('revoked, goals').maybeSingle(),
      supabase.from('strava_activities').select('sport_type, distance_m, started_at').gte('started_at', from).limit(5000),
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

  return (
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
  );
}
