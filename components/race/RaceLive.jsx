'use client';
// The live parts of a race page: countdowns, registration timeline, who is going.
import Link from 'next/link';
import People from '@/components/ui/People';
import { raceCard } from '@/lib/racecard';
import { shareCard } from '@/lib/share';
import { useEffect, useRef, useState } from 'react';
import { daysBetween, inDays, medDate, regState, shortDate, todayIST } from '@/lib/dates';
import { supabase } from '@/lib/supabase';
import { km } from '@/lib/distance';
import { celebrate } from '@/lib/fx';
import { useSession } from '@/components/account/Session';
import { useToday } from '@/components/calendar/RegBadge';
import { SignInForm, Sheet } from '@/components/account/SignIn';
import { band } from '@/lib/band';
import Icon from '@/components/ui/Icon';

// Keyed by its value, so a number that changes is new on the page and drops in.
const Digits = ({ v }) => <i key={v}>{v}</i>;

// Ticks down to the first start if the organiser published one, else to race day.
export function Countdown({ date, buildDay, startTimes }) {
  const today = useToday(buildDay);
  const first = Object.values(startTimes || {}).filter((t) => /^\d{2}:\d{2}$/.test(t)).sort()[0] || null;
  const target = Date.parse(`${date}T${first || '00:00'}:00+05:30`);
  const [now, setNow] = useState(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const n = daysBetween(today, date);
  if (n < 0) return <div className="countdown"><b>Run</b><span>on {shortDate(date)}</span></div>;
  const left = now === null ? null : Math.max(0, target - now);
  if (left === null || left === 0) {
    return (
      <div className="countdown">
        <b>{n === 0 ? 'Today' : n}</b>
        {n > 0 && <span>{n === 1 ? 'day to race day' : 'days to race day'}</span>}
      </div>
    );
  }
  const d = Math.floor(left / 864e5), h = Math.floor(left / 36e5) % 24, m = Math.floor(left / 6e4) % 60, sec = Math.floor(left / 1e3) % 60;
  const two = (v) => String(v).padStart(2, '0');
  return (
    <div className="countdown tick" role="timer" aria-label={`${d} days to ${first ? 'the start' : 'race day'}`}>
      <div><b><Digits v={d} /></b><span>days</span></div>
      <div><b><Digits v={two(h)} /></b><span>hrs</span></div>
      <div><b><Digits v={two(m)} /></b><span>min</span></div>
      <div><b><Digits v={two(sec)} /></b><span>sec</span></div>
      <small>{first ? `to the ${first} start` : 'to race day'}</small>
    </div>
  );
}

// "3h 30m" -> minutes
const cutoffMin = (v) => {
  const m = String(v || '').match(/^(?:(\d+)h)?\s*(?:(\d+)m)?$/);
  return m && (m[1] || m[2]) ? Number(m[1] || 0) * 60 + Number(m[2] || 0) : null;
};
const hms = (sec) => {
  const h = Math.floor(sec / 3600), m = Math.floor(sec / 60) % 60, s = Math.round(sec) % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};
const PACE_KEY = 'runcal:pace';

// Your pace against this race's distances and published cut-offs. Arithmetic only.
export function PaceCalc({ distances, cutoffs }) {
  const [pace, setPace] = useState(390);
  useEffect(() => { try { const v = Number(localStorage.getItem(PACE_KEY)); if (v >= 180 && v <= 600) setPace(v); } catch {} }, []);
  const rows = distances.map((d) => ({ d, km: km(d) })).filter((x) => x.km).sort((a, b) => b.km - a.km);
  if (!rows.length) return null;
  const longest = rows[0].km;
  const marks = [];
  for (let k = 5; k < longest; k += 5) marks.push(k);
  marks.push(longest);
  const change = (v) => { setPace(v); try { localStorage.setItem(PACE_KEY, String(v)); } catch {} };
  return (
    <section className="card card-pad pace">
      <h2>Your finish time</h2>
      <div className="pace-set">
        <output className="pace-now"><b>{Math.floor(pace / 60)}:{String(pace % 60).padStart(2, '0')}</b><span>per km</span></output>
        <input type="range" min="180" max="600" step="5" value={pace} onChange={(e) => change(Number(e.target.value))} aria-label="Your pace per kilometre" />
      </div>
      <ul className="pace-out">
        {rows.map(({ d, km: k }) => {
          const t = pace * k, cut = cutoffMin(cutoffs?.[d]);
          const spare = cut === null ? null : Math.round(cut - t / 60);
          return (
            <li key={d}>
              <span className="dist" data-band={band(d)}>{d}</span>
              <b>{hms(t)}</b>
              {spare !== null && (spare >= 0
                ? <span className="reg reg-open">{spare} min inside the cut-off</span>
                : <span className="reg reg-closing">{-spare} min over the cut-off</span>)}
            </li>
          );
        })}
      </ul>
      {marks.length > 1 && (
        <details className="splits">
          <summary>Even-pace splits</summary>
          <ol>
            {marks.map((k) => <li key={k}><span>{k === longest ? 'Finish' : `${k} km`}</span><b>{hms(pace * k)}</b></li>)}
          </ol>
        </details>
      )}
    </section>
  );
}

// WhatsApp is where Indian running groups plan their season.
export function ShareRace({ name, when, url }) {
  const { say } = useSession();
  const text = `${name}${when ? `, ${when}` : ''}\n${url}`;
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: name, text: `${name}${when ? `, ${when}` : ''}`, url });
      else { await navigator.clipboard.writeText(url); say('Link copied.'); }
    } catch {}
  };
  return (
    <div className="actions-2">
      <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" />WhatsApp</a>
      <button className="btn" onClick={share}><Icon name="share" />Share</button>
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

// The two entry dates in the hero, in the tense that is true today: a closing
// date that has passed reads "Entries closed", not "Entries close".
export function EntryFacts({ ed, buildDay }) {
  const today = useToday(buildDay);
  const { registration_opens: o, registration_closes: c } = ed;
  return (
    <>
      {o && <div className="fact"><dt>{o > today ? 'Entries open' : 'Entries opened'}</dt><dd>{medDate(o)}</dd></div>}
      {c && <div className="fact"><dt>{c < today ? 'Entries closed' : 'Entries close'}</dt><dd>{medDate(c)}</dd></div>}
    </>
  );
}

// Days left, beside the date. Phones only: the full countdown sits further down there.
export function DaysToGo({ date }) {
  const [days, setDays] = useState(null);
  useEffect(() => { setDays(daysBetween(todayIST(), date)); }, [date]);
  if (days === null || days < 0) return null;
  return <span className="days-chip">{days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days} days to go`}</span>;
}

// A runner who tapped "I'm going" and was sent off to sign in comes back to the
// same page. The tap is remembered for a short while so the question they were
// answering is open again, instead of making them find the button a second time.
const WANT_KEY = 'runcal:pending-going';
const WANT_FOR = 30 * 60000;

// Counts for everyone (a cached aggregate); names only for people going themselves (race_people).
export function Going({ editionId, distances, raceName, past: pastAtBuild, date = null, where = '', url = '' }) {
  const { user, profile, city, rsvps, setRsvp, saveProfile, enabled, say } = useSession();
  // The page was built up to 8 hours ago: a race that has happened since is past too.
  const today = useToday(null);
  const past = pastAtBuild || Boolean(date && today && date < today);
  const [counts, setCounts] = useState(null);
  const [failed, setFailed] = useState(false);
  const [people, setPeople] = useState([]);
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState('');
  const [name, setName] = useState('');
  const [homeCity, setHomeCity] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = editionId ? rsvps.get(editionId) : undefined;
  const going = mine !== undefined;

  const turn = useRef(0); // only the latest read lands
  const load = async () => {
    if (!supabase || !editionId) return;
    const me = ++turn.current;
    const { data, error } = await supabase.from('edition_city_counts').select('city, going').eq('edition_id', editionId).order('going', { ascending: false });
    if (me !== turn.current) return;
    // A failed read is not "nobody": keep what is shown.
    if (error) { setFailed(true); return; }
    setFailed(false); setCounts(data);
    // Names only for people going themselves; the database checks that too.
    const p = user ? await supabase.rpc('race_people', { p_edition: editionId }) : { data: [] };
    if (me === turn.current && !p.error) setPeople((p.data || []).map((x) => ({ ...x, tag: [x.city, x.distance].filter(Boolean).join(' · ') })));
  };
  useEffect(() => { load(); }, [editionId, user, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPick(mine || distances[0] || ''); }, [mine, distances]);
  useEffect(() => { setName(profile?.display_name || ''); setHomeCity(profile?.city || city || ''); }, [profile, city]);
  // Back from signing in: pick up where the tap left off.
  useEffect(() => {
    if (!user || !editionId) return;
    let want = null;
    try { want = JSON.parse(localStorage.getItem(WANT_KEY) || 'null'); } catch {}
    if (!want) return;
    if (want.id !== editionId && Date.now() - want.at < WANT_FOR) return; // meant for another race page
    try { localStorage.removeItem(WANT_KEY); } catch {}
    if (want.id === editionId && Date.now() - want.at < WANT_FOR && !past) setOpen(true);
  }, [user, editionId, past]);
  const ask = () => {
    if (!user) { try { localStorage.setItem(WANT_KEY, JSON.stringify({ id: editionId, at: Date.now() })); } catch {} }
    setOpen(true);
  };

  if (!enabled || !editionId) return null;
  const total = (counts || []).reduce((n, c) => n + c.going, 0);
  const max = Math.max(1, ...(counts || []).map((c) => c.going));
  const myCity = profile?.city || city;
  const fromMine = (counts || []).find((c) => c.city.toLowerCase() === (myCity || '').toLowerCase())?.going || 0;

  const others = fromMine - (going ? 1 : 0);

  // Their own card: first name, race, day, days to go. Drawn here, never uploaded.
  async function card() {
    const days = date ? daysBetween(todayIST(), date) : null;
    const blob = await raceCard({ first: (profile?.display_name || '').split(' ')[0], race: raceName, where, when: date ? medDate(date) : '', days, distance: mine || '' });
    const how = await shareCard(blob, 'my-race', `I'm running ${raceName}. Who else is going? ${url}`);
    if (how === 'saved') say('Race card saved. Share it from your photos.');
  }

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    if (!profile || profile.display_name !== name || profile.city !== homeCity) {
      const { error } = await saveProfile({ display_name: name.trim(), city: homeCity.trim(), visibility: profile?.visibility || 'private' });
      if (error) { say(error.message.includes('check') ? 'Name and city need 2 to 40 characters.' : 'Could not save your profile.'); setBusy(false); return; }
    }
    const { error } = await setRsvp(editionId, pick || null);
    setBusy(false);
    if (error) { say(/too_many_rsvps/.test(error.message) ? 'You are going to 30 upcoming races already. Remove one first.' : 'Could not save. Try again.'); return; }
    setOpen(false);
    say(`You're going to ${raceName}.`);
    celebrate();
    load();
  }

  return (
    <section className="card card-pad going">
      <h2>Who is going</h2>
      {counts === null ? <p className="muted">{failed ? 'Could not load. Check your connection.' : 'Loading…'}</p> : total === 0 ? (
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
      {going && people.length > 0 && <People list={people.slice(0, 20)} label="People going" />}
      {going && people.length > 20 && <details className="people-more"><summary className="muted">and {people.length - 20} more</summary><People list={people.slice(20)} label="More people going" /></details>}
      {going && people.length > 0 && <p className="muted" style={{ fontSize: 12.5, marginTop: 6 }}>Only people going see this list, and only those who chose to show. <Link href="/account/">Your choice</Link></p>}
      {!past && (
        <div className="btn-row">
          <button className={`btn ${going ? 'on' : ''}`} onClick={ask}>
            <Icon name={going ? 'check' : 'users'} />{going ? `Going${mine ? ` · ${mine}` : ''}` : "I'm going"}
          </button>
          {going && <button className="btn" onClick={card}><Icon name="share" />My race card</button>}
          {going && <button className="btn ghost" onClick={async () => { const { error } = await setRsvp(editionId, undefined); say(error ? 'Could not remove that. Try again.' : 'Removed.'); if (!error) load(); }}>Not going</button>}
        </div>
      )}
      {!past && myCity && others > 0 && (
        <a className="travel" href={`https://wa.me/?text=${encodeURIComponent(`${others} ${others === 1 ? 'runner' : 'runners'} from ${myCity} ${others === 1 ? 'is' : 'are'} going to ${raceName}${date ? ` on ${medDate(date)}` : ''}${going ? ', and so am I' : ''}. Travelling together?\n${url}`)}`} target="_blank" rel="noopener noreferrer">
          <Icon name="chat" size={15} />{others} {going ? 'more ' : ''}from {myCity} {others === 1 ? 'is' : 'are'} going. Ask your group who is travelling
        </a>
      )}
      <Sheet open={open} onClose={() => setOpen(false)} title={user ? `Going to ${raceName}` : 'Sign in to say you are going'}>
        {!user ? <SignInForm intro="Sign in to say you are going. Others going see you only if you choose to, in your account." /> : (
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
