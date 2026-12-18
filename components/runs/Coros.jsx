'use client';
// COROS on RunCal: the connect and disconnect for a runner's own COROS account.
// Hidden unless the coros flag is on, so nothing here shows before it is proven.
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';

const FN = '/coros/';

async function call(action) {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  const res = await fetch(`${FN}?action=${action}`, { headers: token ? { authorization: `Bearer ${token}` } : {} });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || `request failed: ${res.status}`);
  return body;
}

export default function ConnectCoros() {
  const { say } = useSession();
  const [on, setOn] = useState(false);
  const [conn, setConn] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const { data: flag } = await supabase.from('feature_flags').select('enabled').eq('name', 'coros').maybeSingle();
    setOn(Boolean(flag?.enabled));
    if (!flag?.enabled) return;
    const { data } = await supabase.from('coros_connections').select('coros_name, connected_at, last_synced_at').maybeSingle();
    setConn(data ?? null);
  }, []);

  useEffect(() => { load(); }, [load]);

  if (!on) return null;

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
