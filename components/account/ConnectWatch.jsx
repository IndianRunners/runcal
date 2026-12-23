'use client';
// A runner's own COROS or Garmin account: connect and disconnect.
// Hidden unless its flag is on, so nothing here shows before it is proven.
// Also hidden where a connect would be refused: an account that came in through
// Strava may not add a watch after the fact, unless that is switched on. A button
// that only ever answers 403 is worse than no button.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';

const WATCHES = {
  COROS: { name: 'coros_name', on: 'Your COROS activities come in beside your Strava ones.', off: 'Bring your runs in from COROS instead of, or as well as, Strava.' },
  Garmin: { name: 'display_name', on: 'Garmin sends each new activity here as your watch uploads it.', off: 'Bring your runs in from Garmin. New activities arrive as you upload them; Garmin does not hand over your past ones.' },
};

async function call(key, action, extra = '') {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`/${key}/?action=${action}${extra}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `request failed: ${res.status}`);
  return body;
}

// who: 'COROS' or 'Garmin'.
export default function ConnectWatch({ who }) {
  const key = who.toLowerCase(), watch = WATCHES[who];
  const { say } = useSession();
  const [on, setOn] = useState(false);
  const [can, setCan] = useState(false);
  const [conn, setConn] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: flag } = await supabase.from('feature_flags').select('enabled').eq('name', key).maybeSingle();
    setOn(Boolean(flag?.enabled));
    if (!flag?.enabled) return;
    const [{ data }, { data: after }, { data: origin }] = await Promise.all([
      supabase.from(`${key}_connections`).select(watch.name).maybeSingle(),
      supabase.from('feature_flags').select('enabled').eq('name', `${key}_after_strava`).maybeSingle(),
      supabase.from('account_origin').select('origin').maybeSingle(),
    ]);
    setConn(data ?? null);
    // Already connected: disconnect always works. Otherwise the order decides.
    // No origin row means the account came in some other way, and the order is
    // written for Strava accounts, so it is treated as one.
    setCan(Boolean(data) || origin?.origin === key || Boolean(after?.enabled));
  }, [key, watch]);

  useEffect(() => { load(); }, [load]);
  // The watch's own page returns the runner through the function, which hands the code to
  // this page so the connect finishes as the runner signed in here.
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const code = h.get(`${key}_code`), state = h.get(`${key}_state`);
    if (!code || !state) return;
    window.history.replaceState({}, '', window.location.pathname + window.location.search);
    call(key, 'callback', `&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`)
      .then(() => { say(`${who} is connected.`); load(); }, (e) => say(String(e.message || e)));
  }, [key, who, load, say]);

  if (!on || !can) return null;

  return (
    <section className="card card-pad" style={{ marginBottom: 16 }}>
      <h2>{who}</h2>
      <p className="muted" style={{ margin: '4px 0 10px' }}>
        {conn ? watch.on : watch.off}
      </p>
      {conn ? (
        <>
          <p className="muted" style={{ margin: '0 0 10px' }}>Connected{conn[watch.name] ? ` as ${conn[watch.name]}` : ''}.</p>
          <button type="button" className="btn" disabled={busy} onClick={async () => {
            setBusy(true);
            try { await call(key, 'disconnect'); await load(); say(`${who} disconnected, and your ${who} data is deleted.`); }
            catch (e) { say(String(e.message || e)); }
            setBusy(false);
          }}>{busy ? 'Working…' : `Disconnect ${who}`}</button>
        </>
      ) : (
        <button type="button" className="btn primary" disabled={busy} onClick={async () => {
          setBusy(true);
          try { const r = await call(key, 'connect'); if (r.url) window.location.href = r.url; else throw new Error('no authorise url'); }
          catch (e) { say(String(e.message || e)); setBusy(false); }
        }}>{busy ? `Opening ${who}…` : `Connect ${who}`}</button>
      )}
    </section>
  );
}
