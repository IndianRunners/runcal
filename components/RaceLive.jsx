'use client';
// The live parts of a race page: countdowns, registration timeline, who is going.
import { useEffect, useState } from 'react';
import { daysBetween, shortDate, regState, inDays } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { useSession } from './Session';
import { useToday } from './RegBadge';
import { EmailForm, Sheet } from './SignIn';
import Icon from './Icon';

export function Countdown({ date, buildDay }) {
  const today = useToday(buildDay);
  const n = daysBetween(today, date);
  if (n < 0) return <div className="countdown"><b>Run</b><span>on {shortDate(date)}</span></div>;
  return (
    <div className="countdown">
      <b>{n === 0 ? 'Today' : n}</b>
      {n > 0 && <span>{n === 1 ? 'day to race day' : 'days to race day'}</span>}
    </div>
  );
}

export function RegTimeline({ ed, buildDay }) {
  const today = useToday(buildDay);
  const s = regState(ed, today);
  const { registration_opens: o, registration_closes: c } = ed;
  if (!o && !c) {
    return <p className="muted">The organiser has not published registration dates.</p>;
  }
  let pct = null;
  if (o && c) pct = Math.min(100, Math.max(0, (daysBetween(o, today) / Math.max(1, daysBetween(o, c))) * 100));
  return (
    <div className="timeline">
      <div className="reg-line"><span className={`reg reg-${s.kind}`}>{s.label}</span></div>
      {pct !== null && <div className={`tl-bar ${s.kind}`}><i style={{ width: `${pct}%` }} /></div>}
      <div className="tl-legend">
        <div>Opens<b>{o ? shortDate(o) : '—'}</b></div>
        <div>Closes<b>{c ? shortDate(c) : '—'}</b>{c && s.kind !== 'closed' && <>{inDays(daysBetween(today, c))}</>}</div>
      </div>
    </div>
  );
}

// Public counts only: edition_city_counts is a cached aggregate, never the rsvps rows.
export function Going({ editionId, distances, raceName, past }) {
  const { user, profile, city, rsvps, setRsvp, saveProfile, enabled, say } = useSession();
  const [counts, setCounts] = useState(null);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState('');
  const [name, setName] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = editionId ? rsvps.get(editionId) : undefined;
  const going = mine !== undefined;

  const load = async () => {
    if (!supabase || !editionId) return;
    const { data } = await supabase.from('edition_city_counts').select('city, going').eq('edition_id', editionId).order('going', { ascending: false });
    setCounts(data || []);
  };
  useEffect(() => { load(); }, [editionId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPick(mine || distances[0] || ''); }, [mine, distances]);
  useEffect(() => { setName(profile?.display_name || ''); setHomeCity(profile?.city || city || ''); }, [profile, city]);

  if (!enabled || !editionId) return null;
  const total = (counts || []).reduce((n, c) => n + c.going, 0);
  const max = Math.max(1, ...(counts || []).map((c) => c.going));
  const myCity = profile?.city || city;
  const fromMine = (counts || []).find((c) => c.city.toLowerCase() === (myCity || '').toLowerCase())?.going || 0;

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    if (!profile || profile.display_name !== name || profile.city !== homeCity) {
      const { error } = await saveProfile({ display_name: name.trim(), city: homeCity.trim(), visibility: profile?.visibility || 'private' });
      if (error) { say(error.message.includes('check') ? 'Name and city need 2 to 40 characters.' : 'Could not save your profile.'); setBusy(false); return; }
    }
    const { error } = await setRsvp(editionId, pick || null);
    setBusy(false);
    if (error) { say('Could not save. Try again.'); return; }
    setOpen(false);
    say(`You're going to ${raceName}.`);
    load();
  }

  return (
    <section className="card card-pad going">
      <h2>Who is going</h2>
      {counts === null ? <p className="muted">Loading…</p> : total === 0 ? (
        <p className="muted">Nobody has said they are going yet.</p>
      ) : (
        <>
          <div className="going-big"><b>{total}</b><span className="muted">{total === 1 ? 'runner' : 'runners'} going{myCity && fromMine ? `, ${fromMine} from ${myCity}` : ''}</span></div>
          <ul className="bars">
            {counts.slice(0, 6).map((c) => (
              <li key={c.city} className={c.city.toLowerCase() === (myCity || '').toLowerCase() ? 'me' : ''}>
                <span>{c.city}</span><span className="b"><i style={{ width: `${(c.going / max) * 100}%` }} /></span><span className="n">{c.going}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {!past && (
        <div className="btn-row">
          <button className={`btn ${going ? 'on' : ''}`} onClick={() => setOpen(true)}>
            <Icon name={going ? 'check' : 'users'} />{going ? `Going${mine ? ` · ${mine}` : ''}` : "I'm going"}
          </button>
          {going && <button className="btn ghost" onClick={async () => { await setRsvp(editionId, undefined); say('Removed.'); load(); }}>Not going</button>}
        </div>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={user ? `Going to ${raceName}` : 'Sign in to say you are going'}>
        {!user ? <EmailForm intro="Sign in to say you are going. Only your city is counted. Your name is never shown next to the race." /> : (
          <form className="form" onSubmit={submit}>
            {distances.length > 0 && (
              <div className="field"><span>Distance</span>
                <div className="dist-pick">
                  {distances.map((d) => <button type="button" key={d} className={pick === d ? 'on' : ''} onClick={() => setPick(d)}>{d}</button>)}
                </div>
              </div>
            )}
            <div className="form-grid">
              <label className="field"><span>Your name</span><input required minLength={2} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
              <label className="field"><span>Your city</span><input required minLength={2} maxLength={40} value={homeCity} onChange={(e) => setHomeCity(e.target.value)} /></label>
            </div>
            <button className="btn primary block" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button>
          </form>
        )}
      </Sheet>
    </section>
  );
}
