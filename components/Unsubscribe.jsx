'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase';

// One click from the email: the token alone removes that one follow.
export default function Unsubscribe() {
  const t = useSearchParams().get('t');
  const [state, setState] = useState({ kind: 'working' });
  useEffect(() => {
    if (!supabase || !/^[0-9a-f-]{36}$/.test(t || '')) { setState({ kind: 'bad' }); return; }
    supabase.rpc('unsubscribe', { p_token: t }).then(({ data, error }) =>
      setState(error ? { kind: 'error' } : data ? { kind: 'done', name: data } : { kind: 'gone' }));
  }, [t]);
  const msg = {
    working: ['Stopping emails…', ''],
    done: [`No more emails about ${state.name}`, 'You can follow it again from the race page at any time.'],
    gone: ['Already stopped', 'That link was used before, so there is nothing left to stop.'],
    bad: ['That link is not complete', 'Open the link from the email again, or manage your races from your account.'],
    error: ['Something went wrong', 'Try the link again in a minute.'],
  }[state.kind];
  return (
    <section className="card card-pad" style={{ display: 'grid', gap: 10, maxWidth: 520 }}>
      <h1 style={{ fontSize: 22 }}>{msg[0]}</h1>
      {msg[1] && <p className="muted">{msg[1]}</p>}
      <div className="btn-row"><Link className="btn" href="/">Back to the calendar</Link><Link className="btn ghost" href="/account/">Your races</Link></div>
    </section>
  );
}
