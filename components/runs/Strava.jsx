'use client';
// Strava on RunCal: the round trip that signs a runner up or connects their
// account, and the runner's own recent runs. A runner's Strava data is shown to
// that runner only, which is what Strava's API agreement allows.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { medDate } from '@/lib/dates';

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

async function callFn(action) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(stravaUrl(action), { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `Strava returned ${res.status}`);
  return body;
}

// Sign up, or connect from an account that already exists. Both end at the
// same place: a session for a runner whose Strava is linked to them.
export async function startStrava(action) {
  if (!FN) throw new Error('Strava is not switched on for this build.');
  if (action === 'signup') {
    const res = await fetch(stravaUrl('signup', isMobileDevice() ? { mobile: '1' } : {}));
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error || `Strava returned ${res.status}`);
    return body; // { url, web, mobile }: the caller decides how to open it
  }
  return await callFn('connect');
}

// The one line under the button, so a runner can see the link is live.
export function StravaStatus() {
  const { user } = useSession();
  const [conn, setConn] = useState(undefined);
  useEffect(() => {
    if (!supabase || !user) { setConn(null); return; }
    supabase.from('strava_connections').select('athlete_id, revoked, scope').maybeSingle()
      .then(({ data }) => setConn(data && !data.revoked ? data : null));
  }, [user]);
  if (!user || conn === undefined) return null;
  return <p className="muted" style={{ margin: '8px 0 0' }}>{conn ? `Strava connected, athlete ${conn.athlete_id}.` : 'Strava is not connected yet.'}</p>;
}

// The shape of the block a new connection gets, in the words it will use.
// roadBlock() in the strava function builds the real one from the runner's own
// numbers; this is the same lines with example numbers, shown before connecting.
const BLOCK_EXAMPLE = `"When you're climbing a mountain or involved in any other difficult task, the only way to free yourself from the struggle is to finish it." David Goggins
3 runs of 10K this month \u00b7 12 days unbroken
Powered by RunCal.link`;

export function ConnectStrava() {
  const { user, say } = useSession();
  const [conn, setConn] = useState(undefined);
  const [busy, setBusy] = useState(false);
  const [fallback, setFallback] = useState(null);

  const load = useCallback(() => {
    if (!supabase || !user) { setConn(null); return; }
    supabase.from('strava_connections').select('athlete_id, revoked, scope, description_opt_in').maybeSingle()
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
      setBusy(true);
      try {
        const at = on ? new Date().toISOString() : null;
        const { error } = await supabase.from('strava_connections')
          .update({ description_opt_in: on, description_opt_in_at: at }).eq('user_id', user.id);
        if (error) throw new Error(error.message);
        setConn({ ...conn, description_opt_in: on, description_opt_in_at: at });
        say(on ? 'RunCal will add its lines to your new runs.' : 'RunCal will stop adding lines to your runs.');
      } catch (e) { say(e.message || 'Could not change that setting.'); }
      setBusy(false);
    };
    return (
      <>
      <div className="btn-row" style={{ alignItems: 'center', flexWrap: 'wrap' }}>
        <span><b>Connected</b>, athlete {conn.athlete_id}.</span>
        {!canWrite && (
          <button type="button" className="btn primary" disabled={busy} onClick={async () => {
            setBusy(true);
            try {
              const r = await callFn('connect');
              if (r.mobile) {
                setFallback(r.web);
                setTimeout(() => { window.location.href = r.url; }, 400);
              } else {
                window.location.href = r.url;
              }
            } catch (e) { say(e.message || 'Could not reach Strava.'); setBusy(false); }
          }}>{busy ? 'Opening Strava…' : 'Renew Strava permissions'}</button>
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
        {fallback && <a className="btn" href={fallback}>Nothing happened? Continue in the browser</a>}
      </div>
      {canWrite && (
        <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 10, maxWidth: 560 }}>
          <input type="checkbox" checked={!!conn.description_opt_in} disabled={busy}
            onChange={(e) => setBlock(e.target.checked)} style={{ marginTop: 3 }} />
          <span className="muted">
            Add a few lines to the description of each new run: a running quote, your own numbers, and Powered by RunCal.link.
            Nothing you have written changes, and you can turn this off at any time.
          </span>
        </label>
      )}
      </>
    );
  }

  return (
    <div className="btn-row" style={{ alignItems: 'center' }}>
      <button type="button" className="btn primary" disabled={busy} onClick={async () => {
        setBusy(true);
        try {
          const r = await callFn('connect');
          if (r.mobile) {
            setFallback(r.web);
            setTimeout(() => { window.location.href = r.url; }, 400);
          } else {
            window.location.href = r.url;
          }
        } catch (e) { say(e.message || 'Could not reach Strava.'); setBusy(false); }
      }}>{busy ? 'Opening Strava…' : 'Connect Strava'}</button>
      <span className="muted">Reads your runs so you can tick off the races you actually ran.</span>
      {fallback && <a className="btn" href={fallback}>Nothing happened? Continue in the browser</a>}
      <div style={{ flexBasis: '100%', maxWidth: 560, marginTop: 6 }}>
        <p className="muted" style={{ margin: '0 0 6px' }}>Connecting also adds these lines to the description of each new activity:</p>
        <pre style={{ whiteSpace: 'pre-wrap', margin: 0, font: 'inherit', opacity: 0.85 }}>{BLOCK_EXAMPLE}</pre>
        <p className="muted" style={{ margin: '6px 0 0' }}>
          You can turn it off any time on this page. Nothing you have written changes.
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
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const [a, m] = await Promise.all([
      supabase.rpc('strava_my_recent', { p_limit: 5 }),
      supabase.rpc('strava_race_matches'),
    ]);
    setRecent(a.data || []);
    setMatches(m.data || []);
    // The tags are his, set one activity at a time; read them from his own rows.
    const ids = (a.data || []).map((r) => r.strava_activity_id);
    if (ids.length) {
      const { data } = await supabase.from('strava_activities').select('strava_activity_id, tags_set').in('strava_activity_id', ids);
      setTags(Object.fromEntries((data || []).map((r) => [String(r.strava_activity_id), r.tags_set || []])));
    }
  }, [user]);

  // Nothing is inferred: he ticks the tag he wants on the run he wants.
  const setTag = async (activityId, name, on) => {
    setBusy(true);
    try {
      await callFn('tag', { activity_id: activityId, tags: { [name]: on } });
      await load();
    } catch (e) { say(e.message || 'Could not set that tag.'); }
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
              <span>
                <b>{a.name}</b>
                <small>{medDate(new Date(Date.parse(a.started_at) + 330 * 60000).toISOString().slice(0, 10))} · {(a.distance_m / 1000).toFixed(2)} km{a.pace_s_per_km ? ` · ${Math.floor(a.pace_s_per_km / 60)}:${String(Math.round(a.pace_s_per_km % 60)).padStart(2, '0')} /km` : ''}</small>
              </span>
              <span className="runner-when">
                {match && !match.ticked && (
                  <button type="button" className="btn" disabled={busy} onClick={() => tick(match)}>
                    This is {match.name}, tick it off
                  </button>
                )}
                {match && match.ticked && <span className="muted">Ticked off</span>}
                <span className="muted" style={{ display: 'inline-flex', gap: 10, marginLeft: 10 }}>
                  {[['ForACause', 'For a cause'], ['Competition', 'Competition']].map(([name, label]) => (
                    <label key={name} style={{ display: 'inline-flex', gap: 4, alignItems: 'center' }}>
                      <input type="checkbox" disabled={busy}
                        checked={(tags[String(a.strava_activity_id)] || []).includes(name)}
                        onChange={(e) => setTag(a.strava_activity_id, name, e.target.checked)} />
                      {label}
                    </label>
                  ))}
                </span>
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
  const { say } = useSession();
  const [note, setNote] = useState(null);

  useEffect(() => {
    if (!supabase || !FN) return;
    const q = new URLSearchParams(window.location.search);
    const code = q.get('code');
    const state = q.get('state') || '';
    const done = q.get('strava');
    const t = q.get('t');

    // Take the credential out of the address bar first, before anything else
    // runs: the code and state are one-shot secrets and the t is a live
    // sign-in token, so neither belongs on screen or in history. The values are
    // already in memory above.
    if (code || state || t || done) {
      window.history.replaceState({}, '', window.location.pathname);
    }

    if (code && state) {
      const action = state.includes('.') ? 'signup_callback' : 'callback';
      window.location.replace(stravaUrl(action, { code, state }));
      return;
    }
    if (done === 'signed' && t) {
      supabase.auth.verifyOtp({ token_hash: t, type: 'magiclink' }).then(({ error }) => {
        if (error) { setNote(`Signed in to Strava, but the session did not start: ${error.message}`); return; }
        window.location.replace('/runs/?strava=connected');
      });
      return;
    }
    if (done === 'connected') {
      setNote('Strava is connected.');
      callFn('sync').then((r) => { if (r?.pulled) setNote(`Strava is connected. ${r.pulled} run${r.pulled === 1 ? '' : 's'} pulled in.`); })
        .catch(() => {});
      window.history.replaceState({}, '', '/runs/');
    }
  }, []);

  if (!note) return null;
  return <p className="card card-pad" style={{ marginBottom: 16 }} role="status">{note}</p>;
}
