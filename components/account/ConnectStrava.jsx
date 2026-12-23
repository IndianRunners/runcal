'use client';
import { Fragment, useRef, useState } from 'react';
import { supabase, saveConn } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { useConn } from '@/components/account/useAthlete';
import StravaGo from '@/components/runs/StravaGo';
import { callFn } from '@/lib/strava';

// The shape of the block a new connection gets, in the words it will use.
// roadBlock() in the strava function builds the real one from the runner's own
// numbers; this is the same lines with example numbers, shown before connecting.
const BLOCK_EXAMPLE = `\u{1F3C3} 24.5 km this week \u00b7 3 runs of 10K this month \u00b7 \u{1F525} 12-day streak
\u{1F4AC} \u201cWell done is better than well said.\u201d \u2014 Benjamin Franklin
\u21b3 RunCal.link`;

// One switch per thing RunCal writes. A switch never touched is on, but for OPT_IN, the same
// rule the strava function reads them by. Each saves the moment it changes.
const SWITCHES = [
  ['run', 'Runs'], ['ride', 'Rides'], ['walk', 'Walks'], ['swim', 'Swims'],
  ['goal_line', '🎯 Goal progress'], ['pb', '🥇 Personal bests Strava marks on a run'], ['milestone', '◆ Round totals for the year, like 1,000 km of riding in 2026, each Everest climbed, and each city from Srinagar to Kanyakumari'], ['explore', '🧭 New map squares (about 2 km) explored within 20 km of your city'], ['weather', '🌡️ Temperature'], ['sunrise', '🌅 Minutes before sunrise, on an early start, and 🌕 full-moon nights'], ['aqi', '🌫️ Air quality (AQI) in the temperature line'], ['quotes', '💬 A short quote'], ['countdown', '🗓️ Days to a race you are going to'],
  ['moment_names', 'Name an activity after its moment, like First half marathon, while it still has Strava’s own name'],
  ['smart_names', 'Otherwise, a short name from what the run was, like Negative split 10K, Humid dawn 8K or Long 21K'],
  ['race_title_opt_in', 'Name race-day runs after the race, and mark them a race'],
  ['art', 'Text art: the route drawn in dots ⠙⠒⠚ and a bar per km ▃▅▇ of a run'],
  ['multisport', 'I train for triathlon or duathlon: name bricks and duathlon sessions, and show my build on race pages'],
];
// Off until turned on: they rename a lot, or are only for some athletes.
const OPT_IN = new Set(['smart_names', 'multisport', 'art', 'weather', 'aqi']);
const GAP = new Set(['goal_line', 'moment_names', 'art', 'multisport']);
const PLAN_WEEKS = [12, 16, 20, 24];
const QUOTE_KINDS = [['any', 'Any'], ['grit', 'Grit'], ['calm', 'Calm']];
function WriteSwitches({ conn, setConn }) {
  const { user, say } = useSession();
  const [busy, setBusy] = useState(false);
  // Made-up-from-facts names rename a lot, so that one is off until turned on.
  const on = (k) => (OPT_IN.has(k) ? conn.prefs?.[k] === true : (k === 'race_title_opt_in' ? conn.race_title_opt_in : conn.prefs?.[k]) !== false);
  const flip = async (k, value) => {
    setBusy(true);
    const change = k === 'race_title_opt_in' ? { race_title_opt_in: value } : { prefs: { ...(conn.prefs || {}), [k]: value } };
    setConn({ ...conn, ...change }); // flips at once; put back if the save fails
    const bad = await saveConn(user.id, change);
    if (bad) { setConn(conn); say(bad); }
    setBusy(false);
  };
  return (
    <fieldset className="switches" disabled={busy}>
      {SWITCHES.map(([k, label]) => (
        <Fragment key={k}>
          <label className={`check${GAP.has(k) ? ' gap' : ''}`}>
            <input type="checkbox" checked={on(k)} onChange={(e) => flip(k, e.target.checked)} /><span>{label}</span>
          </label>
          {k === 'quotes' && on('quotes') && (
            <div className="chips sub" role="radiogroup" aria-label="Kind of quote">
              {QUOTE_KINDS.map(([v, name]) => (
                <button key={v} type="button" role="radio" aria-checked={(conn.prefs?.quote_kind || 'any') === v}
                  className={(conn.prefs?.quote_kind || 'any') === v ? 'on' : ''} onClick={() => flip('quote_kind', v)}>{name}</button>
              ))}
            </div>
          )}
          {k === 'multisport' && on('multisport') && (
            <div className="chips sub" role="radiogroup" aria-label="Weeks in your build">
              {PLAN_WEEKS.map((w) => (
                <button key={w} type="button" role="radio" aria-checked={(conn.prefs?.plan_weeks || 20) === w}
                  className={(conn.prefs?.plan_weeks || 20) === w ? 'on' : ''} onClick={() => flip('plan_weeks', w)}>{w}-week build</button>
              ))}
            </div>
          )}
        </Fragment>
      ))}
    </fieldset>
  );
}

export default function ConnectStrava() {
  const { user, say, profile } = useSession();
  const [conn, setConn] = useConn();
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const lines = useRef(null);

  if (!user || conn === undefined) return null;

  if (conn) {
    // A connection made before the write scope existed still works for reading.
    // Renewing asks Strava for the wider grant on the same connection: it goes
    // through the same authorize URL and the same callback, so the athlete id,
    // the cached runs and the row itself stay exactly where they are.
    const canWrite = /(^|[ ,])activity:write([ ,]|$)/.test(conn.scope || '');
    // Their switch, not ours. Off until the runner turns it on, and it stays
    // off until they say otherwise.
    const setBlock = async (on) => {
      // All off is one step further than on: a confirm, and Cancel opens the per-line list instead.
      if (!on && !window.confirm('Stop all of RunCal’s lines on your new activities?\n\nTo drop only some, press Cancel and untick them under Choose which lines.')) {
        if (lines.current) lines.current.open = true;
        return;
      }
      setBusy(true);
      try {
        const at = on ? new Date().toISOString() : null;
        const { data, error } = await supabase.from('strava_connections')
          .update({ description_opt_in: on, description_opt_in_at: at }).eq('user_id', user.id).select('user_id');
        if (error) throw new Error(error.message);
        if (!data?.length) throw new Error('Strava is no longer connected. Reload the page.');
        setConn({ ...conn, description_opt_in: on, description_opt_in_at: at });
        say(on ? 'RunCal will add its lines to your new runs.' : 'RunCal will stop adding lines to your runs.');
      } catch (e) { say(e.message || 'Could not change that setting.'); }
      setBusy(false);
    };
    return (
      <>
      <div className="btn-row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <span><b>Connected</b>{profile?.display_name ? ` as ${profile.display_name}` : ''}.</span>
        {!canWrite && (
          <StravaGo label="Renew Strava permissions" />
        )}
        <button type="button" className="btn" disabled={busy || leaving} onClick={async () => {
          setLeaving(true);
          try {
            await callFn('disconnect');
            setConn(null);
            say('Strava disconnected. Your runs are gone from RunCal.');
          } catch (e) { say(e.message || 'Could not disconnect.'); }
          setLeaving(false);
        }}>{leaving ? 'Disconnecting…' : 'Disconnect'}</button>
        {!canWrite && (
          <span className="muted">Renewing lets RunCal put the countdown line in your own Strava activities. Nothing you have written changes.</span>
        )}
      </div>
      {canWrite && (
        <div style={{ flexBasis: '100%', marginTop: 12 }}>
          {/* The switch itself, in the open. Off until the runner turns it on: we
              do not write into anyone's Strava activity because they connected. */}
          <label className="check small">
            <input type="checkbox" checked={Boolean(conn.description_opt_in)} disabled={busy}
              onChange={(e) => setBlock(e.target.checked)} />
            <span>Add RunCal’s lines to my Strava activities</span>
          </label>
          <p className="muted small" style={{ margin: '4px 0 0', maxWidth: 560 }}>
            {conn.description_opt_in
              ? 'A few short lines at the end of each new activity: your month so far, your streak, a goal, the days to your next race. Your own words are never changed.'
              : 'Off. Nothing is added to your Strava activities until you tick this. RunCal still reads your runs.'}
          </p>
          {conn.description_opt_in && (
            <details id="lines" className="more-opts" style={{ marginTop: 8 }} ref={lines}>
              <summary>Choose which lines</summary>
              <WriteSwitches conn={conn} setConn={setConn} />
            </details>
          )}
        </div>
      )}
      </>
    );
  }

  return (
    <div className="btn-row" style={{ alignItems: 'center' }}>
      <StravaGo label="Connect Strava" />
      <span className="muted">Reads your runs so you can tick off the races you actually ran.</span>
      <div style={{ flexBasis: '100%', maxWidth: 560, marginTop: 6 }}>
        <p className="muted" style={{ margin: '0 0 6px' }}>If you turn it on, RunCal adds lines like these to each new activity:</p>
        <pre style={{ whiteSpace: 'pre-wrap', margin: 0, font: 'inherit', opacity: 0.85 }}>{BLOCK_EXAMPLE}</pre>
        <p className="muted" style={{ margin: '6px 0 0' }}>
          Off unless you turn it on, on this page, after connecting. Nothing you have written changes.
        </p>
      </div>
    </div>
  );
}
