'use client';
// Run buddies: runners in your city who also asked to be found, nearest pace first.
// Off until ticked; only others who ticked it see you (run_buddies in the database).
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import People from '@/components/ui/People';

const pace = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} /km`;

export default function Buddies() {
  const { user, ready, profile, saveProfile, say } = useSession();
  const [list, setList] = useState(null);
  const [flipped, setFlipped] = useState(null); // shown at once, while the save is out
  const on = flipped ?? Boolean(profile?.buddy);
  const city = (profile?.city || '').trim();
  const hasCity = city !== '' && city !== 'India';

  // Asked once the tick is saved: the database lists only for a runner who ticked it.
  const saved = Boolean(profile?.buddy);
  useEffect(() => {
    if (!user || !saved) { setList(null); return; }
    supabase.rpc('run_buddies').then(({ data, error }) => setList(error ? [] : data || []));
  }, [user, saved, city]);

  if (!supabase || !ready) return null;
  const flip = async (v) => {
    setFlipped(v);
    // Name and city ride along: the save is an upsert, and an upsert must carry every required column.
    const { error } = await saveProfile({ display_name: profile.display_name, city: profile.city, buddy: v });
    if (error) say('Could not save that. Try again.');
    setFlipped(null);
  };

  return (
    <section id="buddies" className="card card-pad buddies" aria-labelledby="buddies-h">
      <h2 id="buddies-h">Find a run buddy</h2>
      {!user ? (
        <p className="muted">Runners in your city who run your pace, and want company. <Link href="/account/">Sign in</Link> to find yours.</p>
      ) : !hasCity ? (
        <p className="muted">Add your city in your <Link href="/account/">account</Link> to find runners near you.</p>
      ) : (
        <>
          <label className="check">
            <input type="checkbox" checked={on} disabled={flipped !== null} onChange={(e) => flip(e.target.checked)} />
            <span>Find me a run buddy in {city}</span>
          </label>
          <p className="muted small">Only others in {city} who tick this see you: your name, usual pace and weekly km from your last four weeks, when you run, and your Instagram or Strava to say hello.</p>
          {on && !profile?.instagram && <p className="muted small">Others see you once you add your Instagram in your <Link href="/account/">account</Link>, or connect Strava.</p>}
          {on && saved && list && (list.length
            ? <People label={`Run buddies in ${city}`} list={list.map((b) => ({
                ...b,
                tag: [b.same_race && `Both going to ${b.same_race}`, b.pace_s && pace(b.pace_s), Number(b.km_week) > 0 && `${b.km_week} km a week`, b.usual].filter(Boolean).join(' · '),
              }))} />
            : <p className="muted small">No one else in {city} yet. You will show up for the next runner who ticks this.</p>)}
        </>
      )}
    </section>
  );
}
