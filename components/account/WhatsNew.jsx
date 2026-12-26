'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

// What shipped lately: one quiet line on every runner's dashboard until they close it.
// Change NOW when the links change, and the line shows again once.
const SEEN_KEY = 'runcal:new-seen';
const NOW = '2026-12-medal';

export default function WhatsNew() {
  const [open, setOpen] = useState(false);
  useEffect(() => { try { setOpen(localStorage.getItem(SEEN_KEY) !== NOW); } catch {} }, []);
  if (!open) return null;
  const close = () => { setOpen(false); try { localStorage.setItem(SEEN_KEY, NOW); } catch {} };
  return (
    <p className="whats-new">
      <b>New</b>
      <span><Link href="/finish/#medal">Your race as a 3D medal</Link> · <Link href="/stravawrap2026/#month">Your month as a wrap</Link> · <Link href="/routes/">Ground you’ve covered</Link></span>
      <button type="button" aria-label="Close" onClick={close}>×</button>
    </p>
  );
}
