'use client';
// Training plans are off until the runner turns them on. Nothing about them
// shows in the app before that: no week, no guidance, no nav item. The switch
// is one key in the same strava_connections.prefs the gear and goal switches
// use, so it is per runner, it follows them to another device, and turning it
// off puts the page back to the button.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';

export const PLANS = 'plans';

// true to turn on, false to turn off. Returns the new prefs, or null if the
// save did not land (the caller leaves the screen as it was).
export async function setPlans(user, prefs, on, say) {
  const next = { ...(prefs || {}) };
  if (on) next[PLANS] = true; else delete next[PLANS];
  const { data, error } = await supabase.from('strava_connections').update({ prefs: next }).eq('user_id', user.id).select('user_id');
  if (error || !data?.length) {
    say(error ? 'Could not save that. Try again.' : 'Strava is no longer connected. Reload the page.');
    return null;
  }
  return next;
}

// The way in: one button, on the account page and on the plan page itself.
export function PlansOff({ onEnable, busy, note, disabled = false }) {
  return (
    <section className="card card-pad" aria-labelledby="plans-title">
      <h2 id="plans-title">Training plans</h2>
      <p className="muted" style={{ margin: '6px 0 14px' }}>
        A week to your race, built from your own runs, with strength, recovery and food. Off until you turn it on.
      </p>
      <button type="button" className="btn primary block" onClick={onEnable} disabled={busy || disabled}>
        {busy ? 'Turning on…' : 'Turn on training plans'}
      </button>
      {note && <p className="road-note muted" style={{ margin: '10px 0 0' }}>{note}</p>}
    </section>
  );
}

// What the account page shows once it is on.
export function PlansOn({ onOff, busy }) {
  return (
    <section className="card card-pad" aria-labelledby="plans-on-title">
      <h2 id="plans-on-title">Training plans</h2>
      <p className="muted" style={{ margin: '6px 0 12px' }}>On. Your week to race day, with strength, recovery and food.</p>
      <div className="btn-row">
        <Link className="btn primary" href="/plan/">Open your training plan</Link>
        <button type="button" className="btn ghost" onClick={onOff} disabled={busy}>Turn off</button>
      </div>
    </section>
  );
}

// The account page's card: the button until the runner turns it on, then the
// way in. It shows for a runner with Strava connected, which is who has a week
// to build; nobody else sees a word about it.
export default function PlansCard({ sample = null }) {
  const { user, ready, say } = useSession();
  const [conn, setConn] = useState(sample ? { prefs: {} } : undefined);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (sample) return;
    if (!supabase || !user) { setConn(null); return; }
    let alive = true;
    supabase.from('strava_connections').select('revoked, prefs').maybeSingle()
      .then(({ data }) => { if (alive) setConn(data && !data.revoked ? data : null); })
      .catch(() => { if (alive) setConn(null); });
    return () => { alive = false; };
  }, [user, sample]);

  if (!sample && (!ready || !user)) return null;
  if (conn === undefined || conn === null) return null;

  const on = conn.prefs?.[PLANS] === true;
  const flip = async (value) => {
    if (sample) { setConn({ ...conn, prefs: value ? { ...conn.prefs, [PLANS]: true } : {} }); return; }
    setBusy(true);
    const next = await setPlans(user, conn.prefs, value, say);
    setBusy(false);
    if (!next) return;
    setConn({ ...conn, prefs: next });
    // Turning it on opens the plan: the button is the way in, not a dead end.
    if (value) window.location.assign('/plan/');
  };

  return on
    ? <PlansOn busy={busy} onOff={() => flip(false)} />
    : <PlansOff busy={busy} onEnable={() => flip(true)} />;
}
