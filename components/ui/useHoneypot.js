'use client';
// Honeypot for forms: a field people never see and a minimum fill time.
// A bot that fills every input, or submits about as soon as the form appears,
// gets a normal-looking success and nothing is sent.
// The trap must never catch a person. So its name is one no browser autofill
// recognises (a "website" field can be filled from a contact card along with
// the email), and the minimum time is well under what a quick thumb with
// autofill needs, yet far longer than a script takes.
import { useEffect, useRef, useState } from 'react';

export default function useHoneypot() {
  const shown = useRef(0);
  const [trap, setTrap] = useState('');
  useEffect(() => { shown.current = Date.now(); }, []);
  const field = (
    <div className="hp" aria-hidden="true">
      <label>Leave this empty<input type="text" name="hp_note" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label>
    </div>
  );
  // timed: false leaves out the clock, for a form only a signed-in runner can send.
  const isBot = (timed = true) => trap !== '' || (timed && Date.now() - shown.current < 1200);
  return { field, isBot };
}
