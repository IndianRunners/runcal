'use client';
// Registration status, computed against today in India. Pages are static, so the
// build day renders first and the browser corrects it on load.
import { useEffect, useState } from 'react';
import { regState, todayIST } from '@/lib/dates';

export function useToday(buildDay) {
  const [today, setToday] = useState(buildDay);
  useEffect(() => setToday(todayIST()), []);
  return today;
}

export default function RegBadge({ ed, buildDay, empty = null }) {
  const today = useToday(buildDay);
  const s = regState(ed, today);
  if (!s.label) return empty;
  return <span className={`reg reg-${s.kind}`}>{s.label}</span>;
}
