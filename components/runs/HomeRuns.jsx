'use client';
// The next open runs, on the home page. The runner's own city first.
// Renders nothing until the database has runs to show.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { dayLabel, timeOf, km } from '@/lib/runs';
import { useSession } from '@/components/account/Session';

export default function HomeRuns() {
  const { city } = useSession();
  const [runs, setRuns] = useState(null);
  useEffect(() => {
    if (!supabase) return;
    // Runs only: a ride belongs to ride mode on the runs page and nowhere else.
    supabase.from('open_runs').select('id, title, next_at, city, meeting_point, distance_km, joined').neq('kind', 'ride').order('next_at').limit(40)
      .then(({ data }) => setRuns(data || null));
  }, []);
  if (!runs || !runs.length) return null;
  const mine = city ? runs.filter((r) => (r.city || '').toLowerCase() === city.toLowerCase()) : [];
  const list = (mine.length ? mine : runs).slice(0, 3);
  return (
    <section className="home-runs" aria-label="Open runs">
      <header><h2>Open runs{mine.length ? ` in ${city}` : ''}</h2><Link href="/runs/">All runs</Link></header>
      <ul>
        {list.map((r) => {
          const at = Date.parse(r.next_at);
          return (
            <li key={r.id}>
              <Link href={`/runs/?run=${r.id}`}>
                <small>{dayLabel(at)} · {timeOf(at)}</small>
                <b>{r.title}</b>
                <span>{[r.distance_km != null && km(r.distance_km), r.meeting_point, !mine.length && r.city].filter(Boolean).join(' · ')}</span>
                {r.joined > 0 && <em>{r.joined} joined</em>}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
