'use client';
// COROS on RunCal: the connect and disconnect for a runner's own COROS account.
// Hidden unless the coros flag is on, so nothing here shows before it is proven.
// Also hidden where a connect would be refused: an account that came in through
// Strava may not add COROS after the fact, unless that is switched on. A button
// that only ever answers 403 is worse than no button.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';

const FN = '/coros/';

async function call(action, extra = '') {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`${FN}?action=${action}${extra}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `request failed: ${res.status}`);
  return body;
}

export default function ConnectCoros() {
  const { say } = useSession();
  const [on, setOn] = useState(false);
  const [can, setCan] = useState(false);
  const [conn, setConn] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: flag } = await supabase.from('feature_flags').select('enabled').eq('name', 'coros').maybeSingle();
    setOn(Boolean(flag?.enabled));
    if (!flag?.enabled) return;
    const [{ data }, { data: after }, { data: origin }] = await Promise.all([
      supabase.from('coros_connections').select('coros_name, connected_at, last_synced_at').maybeSingle(),
      supabase.from('feature_flags').select('enabled').eq('name', 'coros_after_strava').maybeSingle(),
      supabase.from('account_origin').select('origin').maybeSingle(),
    ]);
    setConn(data ?? null);
    // Already connected: disconnect always works. Otherwise the order decides.
    // No origin row means the account came in some other way, and the order is
    // written for Strava accounts, so it is treated as one.
    setCan(Boolean(data) || origin?.origin === 'coros' || Boolean(after?.enabled));
  }, []);

  useEffect(() => { load(); }, [load]);
  // COROS returns the runner through the function, which hands the code to
  // this page so the connect finishes as the runner signed in here.
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const code = h.get('coros_code'), state = h.get('coros_state');
    if (!code || !state) return;
    window.history.replaceState({}, '', window.location.pathname + window.location.search);
    call('callback', `&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`)
      .then(() => { say('COROS is connected.'); load(); }, (e) => say(String(e.message || e)));
  }, [load, say]);

  if (!on || !can) return null;

  return (
    <section className="card card-pad" style={{ marginBottom: 16 }}>
      <h2>COROS</h2>
      <p className="muted" style={{ margin: '4px 0 10px' }}>
        {conn ? 'Your COROS activities come in beside your Strava ones.' : 'Bring your runs in from COROS instead of, or as well as, Strava.'}
      </p>
      {conn ? (
        <>
          <p className="muted" style={{ margin: '0 0 10px' }}>Connected{conn.coros_name ? ` as ${conn.coros_name}` : ''}.</p>
          <button type="button" className="btn" disabled={busy} onClick={async () => {
            setBusy(true);
            try { await call('disconnect'); await load(); say('COROS disconnected, and your COROS data is deleted.'); }
            catch (e) { say(String(e.message || e)); }
            setBusy(false);
          }}>{busy ? 'Working…' : 'Disconnect COROS'}</button>
        </>
      ) : (
        <button type="button" className="btn primary" disabled={busy} onClick={async () => {
          setBusy(true);
          try { const r = await call('connect'); if (r.url) window.location.href = r.url; else throw new Error('no authorise url'); }
          catch (e) { say(String(e.message || e)); setBusy(false); }
        }}>{busy ? 'Opening COROS…' : 'Connect COROS'}</button>
      )}
    </section>
  );
}
