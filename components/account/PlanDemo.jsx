'use client';
// A local preview of the training plan in both states, with sample data: the
// runner, the runs and the numbers are invented. ?state=off shows the button a
// runner sees before they turn plans on; anything else shows the plan itself.
// This page is not part of the shipped site.
import { useEffect, useState } from 'react';
import { races } from '@/lib/catalog';
import { startOfIST } from '@/lib/dates';
import { dow } from '@/lib/week';
import Week from '@/components/account/Week';
import { PlansOff } from '@/components/account/Plans';

const DAY = 86400000;
const PACE = 360; // 6:00 /km, an invented steady pace
const PATTERN = [2, 4, 6, 7];
const KM = { 2: 9, 4: 8, 6: 5, 7: 16 };

const raceOf = () => races.find((r) => r.slug === 'tata-mumbai-marathon')
  || races.find((r) => r.next?.date && r.buckets?.includes('half-marathon'))
  || null;

export default function PlanDemo() {
  const [now, setNow] = useState(0);
  const [state, setState] = useState('on');
  useEffect(() => {
    setState(new URLSearchParams(window.location.search).get('state') === 'off' ? 'off' : 'on');
    setNow(Date.now());
  }, []);
  if (!now) return null;
  if (state === 'off') return <PlansOff onEnable={() => {}} busy={false} />;

  const monday = startOfIST('week', now);
  const today = dow(now);
  const at = (day, weeksBack = 0) => monday - weeksBack * 7 * DAY + (day - 1) * DAY + 6.5 * 3600000;
  const run = (t, km) => ({ sport_type: 'Run', distance_m: km * 1000, moving_time_s: km * PACE, started_at: new Date(t).toISOString() });

  const acts = [];
  for (let w = 1; w <= 4; w++) for (const d of PATTERN) acts.push(run(at(d, w), KM[d]));
  // This week: every planned day already behind us but the most recent one,
  // which is the day this runner missed. The page re-plans around it.
  const past = PATTERN.filter((d) => d < today);
  const missed = past.length ? past[past.length - 1] : null;
  for (const d of past) if (d !== missed) acts.push(run(at(d), KM[d]));
  if (PATTERN.includes(today)) acts.push(run(at(today) - 0.5 * 3600000, Math.round(KM[today] * 0.8)));

  const r = raceOf();
  const ahead = r ? [{
    id: r.id, slug: r.slug, name: r.name, city: r.city, editionId: r.next?.id ?? null,
    date: r.next?.date ?? null, hasNext: !!r.next, buckets: r.buckets,
  }] : [];

  return <Week sample={{ acts, ahead, now, conn: { prefs: { plans: true, race_goal: 'hm:120', plan_days: PATTERN, plan_long: 7 } } }} />;
}
