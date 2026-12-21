'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { myActivities } from '@/components/account/Goals';
import { istDay, todayIST } from '@/lib/dates';

const DAY = 864e5;
// Shade by the day's distance, every sport together. A day with only strength or yoga is the lightest.
const level = (m) => (m >= 21000 ? 4 : m >= 10000 ? 3 : m >= 5000 ? 2 : 1);

// The last 53 weeks, one square a day, Monday on top. From the activities already read for the page.
export default function Heatmap() {
  const { user } = useSession();
  const [acts, setActs] = useState(null);
  useEffect(() => { if (supabase && user) myActivities(user.id).then(setActs).catch(() => setActs([])); }, [user]);
  if (!acts?.length) return null;

  const byDay = new Map();
  for (const a of acts) { const d = istDay(a.started_at); byDay.set(d, (byDay.get(d) || 0) + Number(a.distance_m || 0)); }
  const today = Date.parse(`${todayIST()}T00:00:00Z`);
  const end = today + ((7 - new Date(today).getUTCDay()) % 7) * DAY; // this week's Sunday
  const cells = [];
  for (let t = end - (53 * 7 - 1) * DAY; t <= end; t += DAY) {
    const style = { '--w': Math.floor(cells.length / 7) }; // its week, for the order they fill in
    const d = new Date(t).toISOString().slice(0, 10);
    const m = byDay.get(d);
    cells.push(t > today ? <i key={d} className="hm-future" /> : <i key={d} style={style} className={m !== undefined ? `hm-${level(m)}` : undefined} title={`${d}${m ? ` · ${(m / 1000).toFixed(1)} km` : m === 0 ? ' · moved' : ''}`} />);
  }
  const active = [...byDay.keys()].filter((d) => Date.parse(`${d}T00:00:00Z`) > today - 365 * DAY).length;
  return (
    <section className="card card-pad" style={{ marginBottom: 16 }}>
      <h2>Your year</h2>
      <p className="muted" style={{ margin: '4px 0 10px' }}>{active} active {active === 1 ? 'day' : 'days'} in the last 365 · <Link className="linkish" href="/routes/">See it drawn</Link></p>
      <div className="heatmap" role="img" aria-label={`${active} active days in the last year`}>{cells}</div>
    </section>
  );
}
