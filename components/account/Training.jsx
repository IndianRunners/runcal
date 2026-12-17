'use client';
// The account page's training cards: weeks by sport and effort, a race-pace
// goal against his own runs, his shoes and bikes (only once he turns them on),
// and intervals.icu if he links it. Every number is his own; nothing predicted.
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { StravaGo, callFn, GEAR_KEY } from '@/components/runs/Strava';
import { pace } from '@/lib/runs';
import { medDate, istDay, startOfIST } from '@/lib/dates';
import { weekPlan, raceFor, RUN_TYPES } from '@/lib/plan';

const DAY = 86400000, WEEK = 7 * DAY;
const KINDS = [
  { k: 'run', label: 'Run', mark: '🏃', types: RUN_TYPES },
  { k: 'ride', label: 'Bike', mark: '🚴', types: ['Ride', 'VirtualRide', 'EBikeRide', 'GravelRide', 'MountainBikeRide', 'EMountainBikeRide'] },
  { k: 'swim', label: 'Swim', mark: '🏊', types: ['Swim'] },
];
const kindOf = (t) => KINDS.find((k) => k.types.includes(t))?.k ?? null;
const h1 = (n) => n.toFixed(1).replace(/\.0$/, '');

// Each week's hours by sport, Monday to Sunday in India, oldest first.
export function weeksOfHours(acts, weeks, now = Date.now()) {
  const thisWeek = startOfIST('week', now);
  const out = Array.from({ length: weeks }, (_, i) => ({ at: thisWeek - (weeks - 1 - i) * WEEK, run: 0, ride: 0, swim: 0 }));
  for (const a of acts) {
    const k = kindOf(a.sport_type);
    const i = Math.floor((Date.parse(a.started_at) - out[0].at) / WEEK);
    if (k && i >= 0 && i < weeks) out[i][k] += Number(a.moving_time_s || 0) / 3600;
  }
  return out.map((w) => ({ ...w, total: w.run + w.ride + w.swim }));
}

// A finished week against his own four before it: build at 110% or more,
// lighter at 70% or less. Needs at least two of those four to have training.
export function loadLabel(week, before) {
  const had = before.filter((w) => w.total > 0);
  if (had.length < 2) return null;
  const avg = before.reduce((s, w) => s + w.total, 0) / before.length;
  if (!(avg > 0)) return null;
  const r = week.total / avg;
  return r >= 1.1 ? 'build' : r <= 0.7 ? 'lighter' : 'steady';
}

// Race goals: a distance, then a target time or just for fun. Stored as
// "hm:120" (a sub-2 half) or "10k:fun"; the database checks the shape.
const DISTS = [
  { d: '5k', name: '5K', km: 5, bucket: '5k', times: [20, 25, 30, 35] },
  { d: '10k', name: '10K', km: 10, bucket: '10k', times: [45, 50, 60, 70] },
  { d: 'hm', name: 'Half', km: 21.0975, bucket: 'half-marathon', times: [105, 120, 150] },
  { d: 'm', name: 'Marathon', km: 42.195, bucket: 'marathon', times: [210, 240, 270, 300] },
  { d: 'tri', name: 'Triathlon', bucket: 'triathlon', times: [], multi: true },
  { d: 'du', name: 'Duathlon', bucket: 'duathlon', times: [], multi: true },
];
// 25 for a 5K, 1:45 or 2 for a half: how runners say it.
const target = (min, km) => (km <= 10 ? `${min}` : `${Math.floor(min / 60)}${min % 60 ? `:${String(min % 60).padStart(2, '0')}` : ''}`);
export function goalOf(v) {
  const [d, t] = String(v || '').split(':');
  const x = DISTS.find((y) => y.d === d);
  const min = Number(t);
  if (!x || (t !== 'fun' && !(min > 0))) return null;
  const fun = t === 'fun';
  return { v, d, km: x.km, bucket: x.bucket, multi: !!x.multi, s: fun ? null : min * 60,
    label: fun ? (x.multi ? `${x.name} to finish` : `${x.name} for fun`) : `Sub-${target(min, x.km)} ${x.name}` };
}
// The slowest whole-second pace that still finishes under the time.
export const neededPace = (g) => (g.s ? Math.ceil(g.s / g.km) - 1 : null);

async function savePrefs(user, conn, setConn, say, change) {
  const prefs = { ...(conn.prefs || {}), ...change };
  for (const [k, v] of Object.entries(change)) if (v === null) delete prefs[k];
  setConn({ ...conn, prefs });
  const { data, error } = await supabase.from('strava_connections').update({ prefs }).eq('user_id', user.id).select('user_id');
  if (error || !data?.length) { setConn(conn); say(error ? 'Could not save that.' : 'Strava is no longer connected. Reload the page.'); return false; }
  return true;
}

function TrainingWeeks({ acts }) {
  const all = weeksOfHours(acts, 16);
  const weeks = all.slice(-12);
  if (!weeks.some((w) => w.total > 0)) return null;
  const top = Math.max(0.5, ...weeks.map((w) => w.total));
  const now = weeks[weeks.length - 1];
  const used = KINDS.filter((k) => weeks.some((w) => w[k.k] > 0));
  const label = (i) => (i === all.length - 1 ? null : loadLabel(all[i], all.slice(Math.max(0, i - 4), i)));
  const last = label(all.length - 2);
  return (
    <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="weeks-title">
      <h2 id="weeks-title">Training weeks</h2>
      <p className="train-now">
        This week so far: {used.map((k) => <span key={k.k}>{k.mark} {h1(now[k.k])} h</span>)}
      </p>
      <div className="road-bars train-bars" role="img" aria-label={`Hours each week by sport, last 12 weeks`}>
        {weeks.map((w, j) => {
          const i = all.length - weeks.length + j;
          const l = label(i);
          return (
            <span key={w.at} className="road-bar" data-load={l || undefined}
              title={`Week of ${medDate(istDay(new Date(w.at).toISOString()))}: ${h1(w.total)} h${l ? `, ${l} week` : ''}`}>
              <span className="stack" style={{ height: `${Math.max(2, (w.total / top) * 100)}%` }}>
                {w.total === 0 ? <i data-empty="1" style={{ height: '100%' }} /> : used.map((k) => w[k.k] > 0 && <i key={k.k} data-k={k.k} style={{ height: `${(w[k.k] / w.total) * 100}%` }} />)}
              </span>
            </span>
          );
        })}
      </div>
      <p className="road-note muted">
        {used.length > 1 && <span className="train-key">{used.map((k) => <span key={k.k}><i data-k={k.k} />{k.label}</span>)}</span>}
        Hours each week. A dot marks a build week (above your last four) or a lighter one (well under them).
        {last && ` Last week was a ${last} week.`}
      </p>
    </section>
  );
}

function RaceGoal({ acts, conn, setConn, ahead }) {
  const { user, say } = useSession();
  const goal = goalOf(conn.prefs?.race_goal);
  const [d, setD] = useState(goal?.d || null);
  const dist = DISTS.find((x) => x.d === d);
  const since = Date.now() - 42 * DAY;
  // His runs of at least half the race distance in the last six weeks.
  const runs = goal?.km ? acts.filter((a) => KINDS[0].types.includes(a.sport_type) && Date.parse(a.started_at) >= since
    && a.distance_m >= goal.km * 500 && a.moving_time_s > 0) : [];
  const paces = runs.map((a) => a.moving_time_s / (a.distance_m / 1000)).filter((p) => p >= 150);
  const avg = paces.length ? Math.round(paces.reduce((s, p) => s + p, 0) / paces.length) : null;
  const best = paces.length ? Math.round(Math.min(...paces)) : null;
  const need = goal ? neededPace(goal) : null;
  const save = (v) => savePrefs(user, conn, setConn, say, { race_goal: goal?.v === v ? null : v });
  const shown = DISTS.filter((x) => !x.multi || conn.prefs?.multisport === true);
  const multiRace = goal?.multi ? raceFor(goal, ahead) : null;
  return (
    <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="race-goal-title">
      <h2 id="race-goal-title">Race goal</h2>
      <div className="chips" role="radiogroup" aria-label="Distance" style={{ margin: '8px 0 6px' }}>
        {shown.map((x) => (
          <button key={x.d} type="button" role="radio" aria-checked={d === x.d} className={d === x.d ? 'on' : ''}
            onClick={() => (x.multi ? (setD(x.d), save(`${x.d}:fun`)) : setD(d === x.d ? null : x.d))}>{x.name}</button>
        ))}
      </div>
      {dist && !dist.multi && (
        <div className="chips sub-goal" role="radiogroup" aria-label={`${dist.name} target`} style={{ marginBottom: 10 }}>
          {['fun', ...dist.times].map((t) => {
            const v = `${dist.d}:${t}`;
            return <button key={v} type="button" role="radio" aria-checked={goal?.v === v} className={goal?.v === v ? 'on' : ''} onClick={() => save(v)}>{t === 'fun' ? 'Just for fun' : `Sub-${target(t, dist.km)}`}</button>;
          })}
        </div>
      )}
      {!goal && <p className="muted">Pick a distance, then a time or just for fun.</p>}
      {goal && !goal.multi && (
        <dl className="road-facts">
          {need && <div><dt>Needs</dt><dd>{pace(need)} /km</dd></div>}
          <div><dt>Your average</dt><dd>{avg ? `${pace(avg)} /km` : '—'}</dd></div>
          <div><dt>Your fastest</dt><dd>{best ? `${pace(best)} /km` : '—'}</dd></div>
        </dl>
      )}
      {goal && !goal.multi && <Plan acts={acts} goal={goal} ahead={ahead} />}
      {goal && !goal.multi && <p className="road-note"><a href="/plan/" style={{ textDecoration: 'underline' }}>Your full week: strength, recovery and food</a></p>}
      {goal?.multi && <p className="road-note">{multiRace ? <>Your build to <a href={`/race/${multiRace.slug}/`}>{multiRace.name}</a>, phase by phase, is on its race page.</> : `Tap I’m going on a ${goal.d === 'tri' ? 'triathlon' : 'duathlon'} and your build to it shows on its race page.`}</p>}
      {goal && !goal.multi && <p className="road-note muted">{paces.length ? `From your ${paces.length} ${paces.length === 1 ? 'run' : 'runs'} of ${h1(goal.km / 2)} km or more in the last six weeks.` : `No runs of ${h1(goal.km / 2)} km or more in the last six weeks yet.`}{goal.s ? ' Paces on the day differ; these are only your numbers.' : ' No clock on this one: enjoy it.'}</p>}
    </section>
  );
}

// Week by week to the next race, from his own last four weeks. Nothing stored: it is rebuilt each visit.
function Plan({ acts, goal, ahead }) {
  const next = raceFor(goal, ahead);
  if (!next) return <p className="road-note muted">Tap I’m going on a {DISTS.find((x) => x.d === goal.d).name.toLowerCase()} race and a week-by-week plan to it shows here.</p>;
  const wp = weekPlan(acts, goal, next);
  if (!wp) return null;
  if (wp.starts) return <p className="road-note">Your {goal.label} plan for {next.name} starts in {wp.starts} {wp.starts === 1 ? 'week' : 'weeks'}. Till then, easy steady weeks.</p>;
  const [w] = wp.rows, top = Math.max(...wp.rows.map((r) => r.km));
  return (
    <div className="plan">
      <h3>Plan to {next.name}</h3>
      <dl className="road-facts">
        <div><dt>This week</dt><dd>{w.phase === 'race' ? 'Race week' : `${w.km} km`}</dd></div>
        <div><dt>{w.phase === 'race' ? 'Race' : 'Long run'}</dt><dd>{w.long} km</dd></div>
      </dl>
      <div className="road-bars plan-bars" role="img" aria-label={`Run km each week for ${wp.rows.length} weeks to race day`}>
        {wp.rows.map((r, i) => (
          <span key={i} className="road-bar" data-phase={r.phase} data-now={i === 0 || undefined} title={`Week ${i + 1}: ${r.km} km, long run ${r.long} km (${r.phase})`}>
            <span className="stack" style={{ height: `${Math.max(4, (r.km / top) * 100)}%` }}><i style={{ height: '100%' }} /></span>
          </span>
        ))}
      </div>
      <p className="road-note muted">{wp.rows.length === 1 ? 'Race week.' : `${wp.rows.length} weeks to go, this one a ${w.phase} week.`} Rebuilt every Monday from your last four weeks ({Math.round(wp.base)} km a week): at most 10% more a week, every fourth week lighter, then a taper. A guide, not a coach.</p>
    </div>
  );
}

const SHOE_LIMITS = [500, 600, 700, 800, 1000];
function GearCard({ conn, setConn }) {
  const { user, say } = useSession();
  const [busy, setBusy] = useState(false);
  const allowed = /(^|[ ,])profile:read_all([ ,]|$)/.test(conn.scope || '');
  const on = conn.prefs?.gear === true;

  const refresh = async () => {
    try { const r = await callFn('gear'); setConn((c) => ({ ...c, gear: r.gear })); } catch (e) { say(e.message || 'Could not read your gear.'); }
  };
  const turnOn = async () => {
    setBusy(true);
    if (await savePrefs(user, conn, setConn, say, { gear: true })) {
      try { localStorage.setItem(GEAR_KEY, '1'); } catch {}
      if (allowed) await refresh();
      else { setBusy(false); return true; }
    }
    setBusy(false);
    return false;
  };
  const limit = async (id, km) => {
    const limits = { ...(conn.gear_limits || {}) };
    if (limits[id] === km) delete limits[id]; else limits[id] = km;
    setConn({ ...conn, gear_limits: limits });
    const { data, error } = await supabase.from('strava_connections').update({ gear_limits: limits }).eq('user_id', user.id).select('user_id');
    if (error || !data?.length) { setConn(conn); say('Could not save that limit.'); }
  };

  if (!on || !allowed) {
    return (
      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="gear-title">
        <h2 id="gear-title">Shoes and bikes</h2>
        <p className="muted" style={{ margin: '4px 0 10px' }}>Kilometres on each pair of shoes and each bike, as Strava counts them, with a flag when shoes pass the limit you pick. Off until you turn it on{allowed ? '' : '; Strava will ask once to share your gear'}.</p>
        {/* Strava shows shoes and bikes only with one more permission: asked for once. */}
        {allowed ? <button type="button" className="btn" disabled={busy} onClick={turnOn}>{busy ? 'Opening…' : 'Track my shoes and bikes'}</button>
          : <StravaGo className="btn" label="Track my shoes and bikes" params={{ gear: '1' }} onBefore={turnOn} />}
      </section>
    );
  }
  const gear = (conn.gear || []).filter((g) => !g.retired);
  return (
    <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="gear-title">
      <h2 id="gear-title">Shoes and bikes</h2>
      {!gear.length && <p className="muted">No shoes or bikes on your Strava profile yet. Add them in Strava, then <button type="button" className="linkish" onClick={refresh}>check again</button>.</p>}
      {gear.map((g) => {
        const max = conn.gear_limits?.[g.id];
        const over = g.kind === 'shoe' && max && g.km >= max;
        return (
          <div key={g.id} className="gear-row">
            <div className="goal-bar">
              <span><b>{g.kind === 'shoe' ? '👟' : '🚲'} {g.name}</b> · {Math.round(g.km).toLocaleString('en-IN')} km{max ? ` of ${max}` : ''}{over ? ' · past your limit' : ''}</span>
              {max && <i data-over={over ? '1' : '0'} style={{ '--p': `${Math.min(100, (g.km / max) * 100)}%` }} />}
            </div>
            {g.kind === 'shoe' && (
              <div className="chips" role="radiogroup" aria-label={`Limit for ${g.name}`}>
                {SHOE_LIMITS.map((km) => <button key={km} type="button" role="radio" aria-checked={max === km} className={max === km ? 'on' : ''} onClick={() => limit(g.id, km)}>{km} km</button>)}
              </div>
            )}
          </div>
        );
      })}
      <p className="road-note muted">From your Strava profile, refreshed with each sync. <button type="button" className="linkish" onClick={() => savePrefs(user, conn, setConn, say, { gear: false })}>Turn off</button></p>
    </section>
  );
}

// intervals.icu: fitness and fatigue are its own numbers, read with his key.
function Intervals() {
  const { user, say } = useSession();
  const [link, setLink] = useState(undefined);
  const [days, setDays] = useState(null);
  const [f, setF] = useState({ athlete_id: '', api_key: '' });
  const [busy, setBusy] = useState(false);
  const load = async () => {
    const { data } = await supabase.from('intervals_links').select('athlete_id, linked_at').maybeSingle();
    setLink(data || null);
    if (data) { try { setDays((await callFn('intervals')).days); } catch { setDays([]); } }
  };
  useEffect(() => { if (user) load(); }, [user]); // eslint-disable-line react-hooks/exhaustive-deps
  if (link === undefined) return null;

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try { await callFn('intervals_link', f); setF({ athlete_id: '', api_key: '' }); await load(); say('intervals.icu linked.'); } catch (err) { say(err.message); }
    setBusy(false);
  };
  const unlink = async () => {
    const { error } = await supabase.from('intervals_links').delete().eq('user_id', user.id);
    if (error) { say('Could not unlink.'); return; }
    setLink(null); setDays(null);
  };

  if (!link) {
    return (
      <details className="card card-pad intervals" style={{ marginBottom: 16 }}>
        <summary><b>Link intervals.icu</b> <small className="muted">fitness and fatigue, if you use it</small></summary>
        <form className="form" onSubmit={submit} style={{ marginTop: 10 }}>
          <p className="muted">In intervals.icu, open Settings, then Developer Settings. Copy your athlete ID and API key here. The key stays on the server and is only used to read your numbers.</p>
          <label className="field"><span>Athlete ID</span><input value={f.athlete_id} onChange={(e) => setF({ ...f, athlete_id: e.target.value })} placeholder="i12345" autoComplete="off" required /></label>
          <label className="field"><span>API key</span><input value={f.api_key} onChange={(e) => setF({ ...f, api_key: e.target.value })} type="password" autoComplete="off" required /></label>
          <div className="btn-row"><button className="btn" disabled={busy}>{busy ? 'Checking…' : 'Link'}</button></div>
        </form>
      </details>
    );
  }
  const today = days?.[days.length - 1];
  const pts = (key) => {
    if (!days?.length) return '';
    const top = Math.max(1, ...days.map((d) => Math.max(d.fitness, d.fatigue)));
    return days.map((d, i) => `${(i / Math.max(1, days.length - 1)) * 100},${40 - (d[key] / top) * 38}`).join(' ');
  };
  return (
    <section className="card card-pad intervals" style={{ marginBottom: 16 }} aria-labelledby="iv-title">
      <h2 id="iv-title">Fitness and fatigue</h2>
      {today ? (
        <>
          <dl className="road-facts">
            <div><dt>Fitness</dt><dd>{today.fitness}</dd></div>
            <div><dt>Fatigue</dt><dd>{today.fatigue}</dd></div>
            <div><dt>Form</dt><dd>{today.fitness - today.fatigue}</dd></div>
          </dl>
          <svg className="iv-chart" viewBox="0 0 100 40" preserveAspectRatio="none" role="img" aria-label="Fitness and fatigue, last six weeks">
            <polyline points={pts('fitness')} data-k="fitness" /><polyline points={pts('fatigue')} data-k="fatigue" />
          </svg>
          <p className="road-note muted"><span className="train-key"><span><i data-k="fitness" />Fitness</span><span><i data-k="fatigue" />Fatigue</span></span>Last six weeks, as intervals.icu works them out (CTL and ATL).</p>
        </>
      ) : <p className="muted">{days === null ? 'Reading intervals.icu…' : 'intervals.icu has no numbers for the last six weeks, or did not answer.'}</p>}
      <p className="road-note muted">Linked to {link.athlete_id}. <button type="button" className="linkish" onClick={unlink}>Unlink</button></p>
    </section>
  );
}

export default function Training({ acts, conn, setConn, ahead }) {
  return (
    <>
      <TrainingWeeks acts={acts} />
      {acts.some((a) => KINDS[0].types.includes(a.sport_type)) && <RaceGoal acts={acts} conn={conn} setConn={setConn} ahead={ahead} />}
      <GearCard conn={conn} setConn={setConn} />
      <Intervals />
    </>
  );
}
