'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

// What shipped lately: one quiet line on every runner's dashboard until they close it.
// Change NOW when the links change, and the line shows again once.
const SEEN_KEY = 'runcal:new-seen';
const NOW = '2026-12-routes';

// The name switch sits in the Strava card's line list: open it if it is on the page.
function toNames(e) {
  const d = document.getElementById('lines');
  if (!d) return;
  e.preventDefault();
  d.open = true;
  d.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

export default function WhatsNew() {
  const [open, setOpen] = useState(false);
  useEffect(() => { try { setOpen(localStorage.getItem(SEEN_KEY) !== NOW); } catch {} }, []);
  if (!open) return null;
  const close = () => { setOpen(false); try { localStorage.setItem(SEEN_KEY, NOW); } catch {} };
  return (
    <p className="whats-new">
      <b>New</b>
      <span><a href="#strava" onClick={toNames}>Run names</a> · <Link href="/routes/">Your routes, drawn</Link> · <Link href="/stravawrap2026/">Wrap video</Link></span>
      <button type="button" aria-label="Close" onClick={close}>×</button>
    </p>
  );
}
