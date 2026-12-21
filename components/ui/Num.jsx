'use client';
import { useLayoutEffect, useRef, useState } from 'react';

// A number that counts up to its value the first time it shows. It renders the
// real value (so the server's page and the first render agree) and drops to 0
// before the first paint. Shown as it is for anyone whose device asks for less motion.
export default function Num({ value, digits = 0 }) {
  const [shown, setShown] = useState(value);
  const ran = useRef(false);
  useLayoutEffect(() => {
    if (ran.current || !Number.isFinite(value) || value <= 0
      || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      ran.current = true;
      setShown(value);
      return undefined;
    }
    ran.current = true;
    const t0 = performance.now();
    let raf;
    const tick = (t) => {
      const k = Math.min(1, (t - t0) / 800);
      setShown(k === 1 ? value : value * (1 - (1 - k) ** 3));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    setShown(0);
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); setShown(value); };
  }, [value]);
  return shown.toLocaleString('en-IN', { maximumFractionDigits: digits });
}
