'use client';
// Garmin on RunCal: the connect and disconnect for a runner's own Garmin account.
// Hidden unless the garmin flag is on, and hidden where a connect would be
// refused, exactly like COROS. The function behind it is not deployed yet: the
// portal's endpoints, scopes and push registration fill it in first.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';

const FN = '/garmin/';

async function call(action, extra = '') {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`${FN}?action=${action}${extra}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `request failed: ${res.status}`);
  return body;
}

export default function ConnectGarmin() {
  const { say } = useSession();
  const [on, setOn] = useState(false);
  const [can, setCan] = useState(false);
  const [conn, setConn] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: flag } = await supabase.from('feature_flags').select('enabled').eq('name', 'garmin').maybeSingle();
    setOn(Boolean(flag?.enabled));
    if (!flag?.enabled) return;
    const [{ data }, { data: after }, { data: origin }] = await Promise.all([
      supabase.from('garmin_connections').select('display_name, connected_at, last_synced_at').maybeSingle(),
      supabase.from('feature_flags').select('enabled').eq('name', 'garmin_after_strava').maybeSingle(),
      supabase.from('account_origin').select('origin').maybeSingle(),
    ]);
    setConn(data ?? null);
    setCan(Boolean(data) || origin?.origin === 'garmin' || Boolean(after?.enabled));
  }, []);

  useEffect(() => { load(); }, [load]);
  // Garmin returns the runner through the function, which hands the code to
  // this page so the connect finishes as the runner signed in here.
  useEffect(() => {
    const h = new URLSearchParams(window.location.hash.slice(1));
    const code = h.get('garmin_code'), state = h.get('garmin_state');
    if (!code || !state) return;
    window.history.replaceState({}, '', window.location.pathname + window.location.search);
    call('callback', `&code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}`)
      .then(() => { say('Garmin is connected.'); load(); }, (e) => say(String(e.message || e)));
  }, [load, say]);

  if (!on || !can) return null;

  return (
    <section className="card card-pad" style={{ marginBottom: 16 }}>
      <h2>Garmin</h2>
      <p className="muted" style={{ margin: '4px 0 10px' }}>
        {conn
          ? 'Garmin sends each new activity here as your watch uploads it.'
          : 'Bring your runs in from Garmin. New activities arrive as you upload them; Garmin does not hand over your past ones.'}
      </p>
      {conn ? (
        <>
          <p className="muted" style={{ margin: '0 0 10px' }}>Connected{conn.display_name ? ` as ${conn.display_name}` : ''}.</p>
          <button type="button" className="btn" disabled={busy} onClick={async () => {
            setBusy(true);
            try { await call('disconnect'); await load(); say('Garmin disconnected, and your Garmin data is deleted.'); }
            catch (e) { say(String(e.message || e)); }
            setBusy(false);
          }}>{busy ? 'Working…' : 'Disconnect Garmin'}</button>
        </>
      ) : (
        <button type="button" className="btn primary" disabled={busy} onClick={async () => {
          setBusy(true);
          try { const r = await call('connect'); if (r.url) window.location.href = r.url; else throw new Error('no authorise url'); }
          catch (e) { say(String(e.message || e)); setBusy(false); }
        }}>{busy ? 'Opening Garmin…' : 'Connect Garmin'}</button>
      )}
    </section>
  );
}
