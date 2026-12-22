'use client';
// Strava on RunCal: the round trip that signs a runner up or connects their
// account, and the runner's own recent runs. A runner's Strava data is shown to
// that runner only, which is what Strava's API agreement allows.
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { supabase, saveConn } from '@/lib/supabase';
import { useSession, takePage } from '@/components/account/Session';
import { medDate, istDay } from '@/lib/dates';
import { pace } from '@/lib/runs';

// Every Strava call goes through our own host. /strava/ is a rewrite to the
// function, so the address bar stays on runcal.link even when the call is a
// navigation rather than a fetch.
const FN = '/strava/';

// A phone or tablet, decided the way the request asked: a mobile user agent, a
// coarse pointer with touch, or iPadOS pretending to be a Mac. Never width alone.
export const isMobileDevice = () => {
  if (typeof window === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const phoneUa = /Android|iPhone|iPod|iPad|Windows Phone|IEMobile|Opera Mini|Mobile/i.test(ua);
  const iPadOnMac = /Macintosh/i.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  const coarse = typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches;
  const touch = (navigator.maxTouchPoints || 0) > 0;
  return phoneUa || iPadOnMac || (coarse && touch);
};

export const stravaUrl = (action, params = {}) => {
  const here = typeof window !== 'undefined' ? window.location.origin : 'https://runcal.link';
  const u = new URL(FN, here);
  u.searchParams.set('action', action);
  for (const [k, v] of Object.entries(params)) if (v) u.searchParams.set(k, v);
  return u.toString();
};

// A call to the function as the signed-in runner. With a payload it is a POST:
// the actions that change something read what to change from the body.
async function callFn(action, payload, params) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const headers = token ? { authorization: `Bearer ${token}` } : {};
  const res = await fetch(stravaUrl(action, params), payload
    ? { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(payload) }
    : { headers });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Strava returned ${res.status}`);
  return body;
}

// What the function says when it refuses, in words a runner can act on.
const WHY = [
  [/already linked/i, 'That Strava account is already linked to another RunCal account. Sign in to that one, or disconnect Strava there first.'],
  [/activity:read/i, 'Strava needs the box for viewing your activities ticked. Connect again and leave it on.'],
  [/sign in first|another account|not yours/i, 'Sign in to RunCal in this browser, then connect Strava again.'],
  [/state|expired|code/i, 'That Strava link has expired or was already used. Start again from the button.'],
];
const why = (e, fallback) => (WHY.find(([re]) => re.test(e?.message || '')) || [])[1] || fallback;

// A status code is not something to show a runner. The function's own words
// are worth keeping; "Strava returned 404" and a bare network error are not.
export function readable(e) {
  const m = String(e?.message || '').trim();
  if (!m) return 'Could not reach Strava. Tap to try again.';
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(m)) return 'No connection. Tap to try again.';
  if (/^strava returned \d+$/i.test(m) || /^http \d+/i.test(m) || /^\d{3}$/.test(m)) return 'Could not reach Strava. Tap to try again.';
  return m;
}

// Sign up, or connect from an account that already exists. Both end at the
// same place: a session for a runner whose Strava is linked to them.
const NONCE_KEY = 'runcal:strava-nonce';
// Set while gear is on for the account last signed in here, so sign-in asks for it too.
export const GEAR_KEY = 'runcal:gear';
// The value this browser kept when it started a Strava sign-up, if it is fresh.
function ownNonce() {
  try {
    const v = JSON.parse(localStorage.getItem(NONCE_KEY) || 'null');
    return v?.n && Date.now() - v.at < 30 * 60 * 1000 ? v.n : null;
  } catch { return null; }
}

// The Strava app returns the runner to the phone's default browser (Safari on
// an iPhone). From a home-screen RunCal or another iPhone browser that is not
// where sign-in started, so those stay on Strava's web page instead.
const appHop = () => isMobileDevice()
  && !window.matchMedia?.('(display-mode: standalone)').matches && !navigator.standalone
  && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(navigator.userAgent);

// Kept in this browser: a sign-in (Strava, COROS or Garmin) only finishes where
// it started. A fresh one is reused, so two sign-in buttons on a page agree.
export function browserNonce() {
  let nonce = null;
  try { const v = JSON.parse(localStorage.getItem(NONCE_KEY) || 'null'); if (v?.n && Date.now() - v.at < 10 * 60000) nonce = v.n; } catch {}
  if (!nonce) {
    nonce = crypto.randomUUID();
    try { localStorage.setItem(NONCE_KEY, JSON.stringify({ n: nonce, at: Date.now() })); } catch {}
  }
  return nonce;
}

export async function startStrava(action, params) {
  if (!FN) throw new Error('Strava is not switched on for this build.');
  if (action === 'signup') {
    const nonce = browserNonce();
    let gear = null;
    try { gear = localStorage.getItem(GEAR_KEY) === '1' ? '1' : null; } catch {}
    const res = await fetch(stravaUrl('signup', { nonce, gear, mobile: appHop() ? '1' : '0' }));
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Strava returned ${res.status}`);
    return body; // { url, web, mobile }: the caller decides how to open it
  }
  return await callFn('connect', null, { ...params, mobile: appHop() ? '1' : '0' });
}

// A Strava button for a signed-in runner. On a phone or iPad it takes two taps
// on purpose: the first makes the link, the second is a real tap on it, which
// is the only way iOS hands a link to the Strava app. Desktop goes straight on.
// onBefore runs first and may return false to stop.
export function StravaGo({ label, params, onBefore, className = 'btn primary' }) {
  const { say } = useSession();
  const [go, setGo] = useState(null);
  const [busy, setBusy] = useState(false);
  if (go) return <><a className={className} href={go.url}>Open Strava</a><a className="btn ghost" href={go.web}>Use the browser</a></>;
  return (
    <button type="button" className={className} disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        if (onBefore && (await onBefore()) === false) { setBusy(false); return; }
        const r = await startStrava('connect', params);
        if (r.mobile) setGo(r); else window.location.href = r.url;
      } catch (e) { say(readable(e)); setBusy(false); }
    }}>{busy ? 'Opening…' : label}</button>
  );
}
export { callFn };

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

export function ConnectStrava() {
  const { user, say, profile } = useSession();
  const [conn, setConn] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const lines = useRef(null);

  const load = useCallback(() => {
    if (!supabase || !user) { setConn(null); return; }
    supabase.from('strava_connections').select('athlete_id, revoked, scope, description_opt_in, prefs, race_title_opt_in').maybeSingle()
      .then(({ data }) => setConn(data && !data.revoked ? data : null));
  }, [user]);

  useEffect(() => { load(); }, [load]);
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
        <button type="button" className="btn" disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            await callFn('disconnect');
            setConn(null);
            say('Strava disconnected. Your runs are gone from RunCal.');
          } catch (e) { say(e.message || 'Could not disconnect.'); }
          setBusy(false);
        }}>{busy ? 'Disconnecting…' : 'Disconnect'}</button>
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

// A runner's own recent runs, and the one action that matters: this is the
// race I ran, tick it off. Matches come from the database, never from here.
export function StravaRuns() {
  const { user, say } = useSession();
  const [recent, setRecent] = useState(null);
  const [matches, setMatches] = useState([]);
  const [tags, setTags] = useState({});
  const [photos, setPhotos] = useState({});
  const [canTag, setCanTag] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const [a, m, c] = await Promise.all([
      supabase.rpc('strava_my_recent', { p_limit: 5 }),
      supabase.rpc('strava_race_matches'),
      supabase.from('strava_connections').select('revoked, scope, description_opt_in').maybeSingle(),
    ]);
    setRecent(a.data || []);
    setMatches(m.data || []);
    // A tag is written into the runner's own Strava activity. That needs the
    // write permission and their switch on; without both the boxes would only
    // ever answer with an error, so they are not shown.
    setCanTag(!!c.data && !c.data.revoked && !!c.data.description_opt_in && /(^|[ ,])activity:write([ ,]|$)/.test(c.data.scope || ''));
    // The tags are his, set one activity at a time; read them from his own rows.
    const ids = (a.data || []).map((r) => r.strava_activity_id);
    if (ids.length) {
      const { data } = await supabase.from('runner_activities').select('strava_activity_id, tags_set, photo_url').in('strava_activity_id', ids);
      setTags(Object.fromEntries((data || []).map((r) => [String(r.strava_activity_id), r.tags_set || []])));
      setPhotos(Object.fromEntries((data || []).filter((r) => r.photo_url).map((r) => [String(r.strava_activity_id), r.photo_url])));
    }
  }, [user]);

  // Nothing is inferred: he ticks the tag he wants on the run he wants.
  const setTag = async (activityId, name, on) => {
    setBusy(true);
    try {
      await callFn('tag', { activity_id: activityId, tags: { [name]: on } });
      await load();
    } catch (e) { say(/Strava said/.test(e.message || '') ? 'Strava did not take that tag. Try again in a minute.' : 'Could not set that tag.'); }
    setBusy(false);
  };

  useEffect(() => { load(); }, [load]);
  if (!user || !recent || recent.length === 0) return null;

  const tick = async (row) => {
    setBusy(true);
    const { data, error } = await supabase.rpc('tick_race_off', { p_edition: row.edition_id, p_activity: row.strava_activity_id });
    setBusy(false);
    if (error || !data) { say('Could not tick that one off.'); return; }
    say(`Ticked off ${row.name}.`);
    load();
  };

  return (
    <section className="card" style={{ marginBottom: 16 }}>
      <h2 className="month-head">Your Strava runs</h2>
      <ul className="runner-races">
        {recent.map((a) => {
          const match = matches.find((m) => String(m.strava_activity_id) === String(a.strava_activity_id));
          return (
            <li key={a.strava_activity_id}>
              {photos[String(a.strava_activity_id)] && <img className="act-photo" src={photos[String(a.strava_activity_id)]} alt="" loading="lazy" referrerPolicy="no-referrer" />}
              <span>
                <b>{a.name}</b>
                <small>{medDate(istDay(a.started_at))} · {(a.distance_m / 1000).toFixed(2)} km{a.pace_s_per_km ? ` · ${pace(Math.round(a.pace_s_per_km))} /km` : ''} · <a href={`/finish/?run=${a.strava_activity_id}`}>Receipt</a></small>
              </span>
              <span className="runner-when">
                {match && !match.ticked && (
                  <button type="button" className="btn" disabled={busy} onClick={() => tick(match)}>
                    This is {match.name}, tick it off
                  </button>
                )}
                {match && match.ticked && <span className="muted">Ticked off</span>}
                {canTag && <span className="muted" style={{ display: 'inline-flex', gap: 10, marginLeft: 10 }}>
                  {[['ForACause', 'For a cause'], ['Competition', 'Competition']].map(([name, label]) => (
                    <label key={name} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                      <input type="checkbox" disabled={busy}
                        checked={(tags[String(a.strava_activity_id)] || []).includes(name)}
                        onChange={(e) => setTag(a.strava_activity_id, name, e.target.checked)} />
                      {label}
                    </label>
                  ))}
                </span>}
              </span>
            </li>
          );
        })}
      </ul>
      {matches.filter((m) => !m.ticked).length === 0 && (
        <p className="muted" style={{ margin: '10px 0 0' }}>Say you are going to a race and a matching run will show up here to tick off.</p>
      )}
    </section>
  );
}

// The page Strava sends the runner back to. Sign-up and connect arrive on the
// same path, so the state decides which exchange to run: a signed state carries
// a dot, a stored one is a plain uuid.
export function StravaReturn() {
  const [note, setNote] = useState(null);
  // Set when a sign-in came back to a browser that did not start it: the provider
  // to start again from here, so the runner always has something to tap.
  const [again, setAgain] = useState(null);

  useEffect(() => {
    if (!supabase || !FN) return;
    const q = new URLSearchParams(window.location.search);
    // Sign-in tokens come in the fragment, which never reaches a server log.
    for (const [k, v] of new URLSearchParams(window.location.hash.slice(1))) q.set(k, v);
    const code = q.get('code');
    const state = q.get('state') || '';
    const done = q.get('strava');
    const t = q.get('t');
    const n = q.get('n');
    const refused = q.get('error');

    // Take the credential out of the address bar first, before anything else
    // runs: the code and state are one-shot secrets and the t is a live
    // sign-in token, so neither belongs on screen or in history. The values are
    // already in memory above.
    if (code || state || t || done) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    const connected = () => {
      setNote('Strava is connected.');
      callFn('sync').then((r) => { if (r?.pulled) setNote(`Strava is connected. ${r.pulled} run${r.pulled === 1 ? '' : 's'} pulled in.`); })
        .catch(() => {});
    };

    // Cancel on Strava's screen comes back here with an error and no code.
    // Nothing was connected, so nothing may say that it was.
    if (refused && !code) {
      if (done) setNote(done === 'signup' ? 'Strava sign-up was cancelled. Nothing was created.' : 'Strava was not connected. Nothing changed.');
      return;
    }
    // The function could not finish a sign-up and sent the runner back to say so.
    if (done === 'failed') {
      setNote(why({ message: q.get('why') || '' }, 'Strava sign-up did not finish. Try again from Sign in.'));
      return;
    }
    // A sign-up this browser did not start, or started too long ago: someone
    // else's link. Following it would sign this browser into their account.
    const via = done === 'signed' ? 'Strava' : q.get('coros') === 'signed' ? 'COROS' : q.get('garmin') === 'signed' ? 'Garmin' : null;
    const foreign = (browser) => {
      if (browser && browser === ownNonce()) return false;
      const who = via || 'Strava';
      setNote(`${who} came back to a different browser, so this one is not signed in. Start again here and it finishes here.`);
      setAgain(who);
      return true;
    };
    if (code && state.includes('.')) {
      // Sign-up: nobody is signed in yet, so the function finishes it and sends
      // the browser back with a one-time sign-in token.
      if (foreign(state.split('.')[2])) return;
      window.location.replace(stravaUrl('signup_callback', { code, state }));
      return;
    }
    if (code && state) {
      // Connect: sent as the signed-in runner, so the function can check that
      // the Strava account is being linked by the runner who asked for it.
      setNote('Connecting Strava…');
      (async () => {
        try {
          await callFn('callback', null, { code, state });
          connected();
        } catch (e) {
          // No answer at all (a redirect the browser would not follow, a dropped
          // line) is not a refusal: the connection row says what happened.
          const { data } = e instanceof TypeError
            ? await supabase.from('strava_connections').select('revoked').maybeSingle() : { data: null };
          if (data && !data.revoked) connected();
          else setNote(why(e, 'Strava could not be connected. Try again from your account page.'));
        }
      })();
      return;
    }
    if (via && t) {
      if (foreign(n)) return;
      try { localStorage.removeItem(NONCE_KEY); } catch {}
      supabase.auth.verifyOtp({ token_hash: t, type: 'magiclink' }).then(({ error }) => {
        if (error) { setNote(`${via} said yes, but the sign-in did not start. Try Sign in again.`); return; }
        // Back to the page the runner was on when they chose Strava.
        const back = takePage();
        window.location.replace(back && back !== '/runs/' ? back : via === 'Strava' ? '/runs/?strava=connected' : '/runs/');
      });
      return;
    }
    if (done === 'connected') connected();
  }, []);

  // A sign-in that landed in the wrong browser used to end in a sentence and no
  // way on. This starts the same provider again from this browser, which is where
  // the callback will now come back to.
  const restart = async (who) => {
    setAgain(null);
    setNote(`Opening ${who}...`);
    try {
      if (who === 'Strava') {
        const r = await startStrava('signup');
        window.location.href = r.mobile && r.web ? r.web : r.url;
        return;
      }
      const res = await fetch(`/${who.toLowerCase()}/?action=connect&mode=signin&nonce=${browserNonce()}`);
      const body = await res.json().catch(() => ({}));
      if (!res.ok || !body.url) throw new Error(body.error || `${who} did not answer`);
      window.location.href = body.url;
    } catch (e) {
      setNote(readable(e));
      setAgain(who);
    }
  };

  if (!note) return null;
  return (
    <div className="card card-pad" style={{ marginBottom: 16 }} role="status">
      <p style={{ margin: 0 }}>{note}</p>
      {again && (
        <button type="button" className="btn primary" style={{ marginTop: 12 }} onClick={() => restart(again)}>
          Continue with {again} here
        </button>
      )}
    </div>
  );
}
