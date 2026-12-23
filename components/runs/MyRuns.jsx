'use client';
import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import People from '@/components/ui/People';
import Icon from '@/components/ui/Icon';

// Runners the host ticked at the same runs as you, so a good chat at a run is not the last one.
export function Met() {
  const [list, setList] = useState([]);
  useEffect(() => { supabase.rpc('run_met').then(({ data }) => setList(data || []), () => {}); }, []);
  if (!list.length) return null;
  return (
    <section className="card card-pad" style={{ marginBottom: 12 }}>
      <h2>People you’ve run with</h2>
      <People label="People you’ve run with" list={list.map((p) => ({ ...p, tag: p.last_run + (p.together > 1 ? ` and ${p.together - 1} more` : '') }))} />
      <p className="muted small" style={{ marginTop: 8 }}>From runs where the host ticked who came. Others find you here only if you show yourself. <a href="/account/">Your choice</a></p>
    </section>
  );
}

export function CalendarLink() {
  const { say } = useSession();
  const [token, setToken] = useState(null);
  const get = useCallback(async (reset = false) => {
    const { data, error } = await supabase.rpc('my_calendar_token', { p_reset: reset });
    if (!error) setToken(data);
    return !error;
  }, []);
  useEffect(() => { get(); }, [get]);
  if (!token) return null;
  // The subscription URL is on our own host: /feed/<token>/ is a rewrite to the
  // feed, so what a runner pastes into Apple or Google Calendar reads runcal.link
  // and no longer carries the publishable key.
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://runcal.link';
  const https = `${origin}/feed/${token}/`;
  const webcal = https.replace(/^https?:/, 'webcal:');
  return (
    <section className="rail-card cal-link">
      <header className="rail-head"><h2>Your calendar</h2></header>
      <p className="muted pad">Link once. Every run you add or join shows up in your own calendar and stays up to date.</p>
      <div className="btn-row pad">
        <a className="btn" href={webcal}><Icon name="cal" />Apple or Outlook</a>
        <a className="btn" href={`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`} target="_blank" rel="noopener noreferrer"><Icon name="cal" />Google Calendar</a>
        <button className="btn" onClick={async () => { await navigator.clipboard.writeText(https); say('Calendar link copied.'); }}><Icon name="copy" />Copy link</button>
        <button className="btn ghost" onClick={async () => { if (window.confirm('Make a new link? The old one stops working.') && await get(true)) say('New calendar link made. Link your calendar again.'); }}>Reset link</button>
      </div>
    </section>
  );
}
