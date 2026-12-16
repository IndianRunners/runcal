'use client';
// Run or ride: one quiet switch, remembered on this device. Running is the default.
import { useEffect, useState } from 'react';

const KEY = 'runcal-mode';
const EVENT = 'runcal-mode';

export function useMode() {
  const [mode, setMode] = useState('run');
  useEffect(() => {
    const read = () => { try { setMode(localStorage.getItem(KEY) === 'ride' ? 'ride' : 'run'); } catch {} };
    read();
    window.addEventListener(EVENT, read);
    window.addEventListener('storage', read);
    return () => { window.removeEventListener(EVENT, read); window.removeEventListener('storage', read); };
  }, []);
  const set = (v) => {
    try { localStorage.setItem(KEY, v === 'ride' ? 'ride' : 'run'); } catch {}
    window.dispatchEvent(new Event(EVENT));
  };
  return [mode, set];
}
