'use client';
import { useState } from 'react';
import { useSession } from '@/components/account/Session';
import { readable, startStrava } from '@/lib/strava';

// A Strava button for a signed-in runner. On a phone or iPad it takes two taps
// on purpose: the first makes the link, the second is a real tap on it, which
// is the only way iOS hands a link to the Strava app. Desktop goes straight on.
// onBefore runs first and may return false to stop.
export default function StravaGo({ label, params, onBefore, className = 'btn primary' }) {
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
