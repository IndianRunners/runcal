'use client';
// Honeypot for forms: a field people never see and a minimum fill time.
// A bot that fills every input, or submits within 2 seconds of the form
// appearing, gets a normal-looking success and nothing is sent.
import { useEffect, useRef, useState } from 'react';

export default function useHoneypot() {
  const shown = useRef(0);
  const [trap, setTrap] = useState('');
  useEffect(() => { shown.current = Date.now(); }, []);
  const field = (
    <div className="hp" aria-hidden="true">
      <label>Leave this empty<input type="text" name="website" tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label>
    </div>
  );
  const isBot = () => trap !== '' || Date.now() - shown.current < 2000;
  return { field, isBot };
}
