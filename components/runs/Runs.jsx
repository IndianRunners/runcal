'use client';
// Daily runs: your own runs, private unless you open them, and open group
// runs anyone can join. Lists load live; nothing here is built ahead of time.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { nextAt, RUN_CITIES, shakeoutOpen } from '@/lib/runs';
import { todayIST } from '@/lib/dates';
import { byClub } from '@/lib/clubs';
import { useMode } from '@/lib/mode';
import { useSession } from '@/components/account/Session';
import { SignInForm, Sheet } from '@/components/account/SignIn';
import Icon from '@/components/ui/Icon';
import RunList from '@/components/runs/RunList';
import Invite from '@/components/runs/Invite';
import RunForm from '@/components/runs/RunForm';
import RunDetail from '@/components/runs/RunDetail';
import { CalendarLink, Met } from '@/components/runs/MyRuns';

// races: upcoming dated races { slug, name, city, date }. fixedCity pins the list to one city.
// club: an entry of data/clubs.json; only what is hosted for it, and new ones start as its own.
export default function Runs({ races = [], fixedCity = '', club = null }) {
  const { user, ready, enabled, city: myCity } = useSession();
  const [tab, setTab] = useState('open');
  const [open, setOpen] = useState(null);
  const [mine, setMine] = useState([]);
  const [failed, setFailed] = useState(false);
  const [city, setCity] = useState(fixedCity);
  const [when, setWhen] = useState('all');
  const [mode, setMode] = useMode();
  const ride = club ? club.kind === 'ride' : mode === 'ride';
  useEffect(() => { setWhen('all'); }, [ride]);
  const [sel, setSel] = useState(null);
  const [form, setForm] = useState(null); // null, a preset for a new run, or a run to edit
  const [signIn, setSignIn] = useState(false);
  const [want, setWant] = useState(null);
  const [invite, setInvite] = useState(null);
  const [today, setToday] = useState(null);
  useEffect(() => { setToday(todayIST()); }, []);

  const raceNames = useMemo(() => Object.fromEntries(races.map((x) => [x.slug, x.name])), [races]);
  // Races whose shakeout window is open today.
  const shakeRaces = useMemo(() => (today ? races.filter((x) => x.flagship && shakeoutOpen(x.date, today)) : []), [races, today]);

  const load = useCallback(async () => {
    if (!supabase) return;
    // All three reads leave together; the joined runs come with their join.
    // A request that cannot leave at all throws rather than answering with an error.
    const [o, h, j] = await Promise.all([
      supabase.from('open_runs').select('*').order('next_at').limit(200),
      user ? supabase.from('runs').select('*').eq('host_id', user.id) : { data: [] },
      user ? supabase.from('run_joins').select('runs(*)').eq('user_id', user.id) : { data: [] },
    ]).catch((e) => [{ error: e }, { data: [] }, { data: [] }]);
    // One failed request is a bad moment on the line, not the feature being off:
    // say so, keep whatever list is already on screen, and offer another go.
    if (o.error || h.error || j.error) { setFailed(true); return; }
    setFailed(false);
    const hosted = h.data || [];
    const joined = (j.data || []).map((x) => x.runs).filter(Boolean);
    const hostIds = new Set(hosted.map((r) => r.id)), joinIds = new Set(joined.map((r) => r.id));
    setOpen(o.data.map((r) => ({ ...r, visibility: 'open', at: Date.parse(r.next_at), hosting: hostIds.has(r.id), joined_by_me: joinIds.has(r.id) })));
    setMine([...hosted.map((r) => ({ ...r, hosting: true })), ...joined.map((r) => ({ ...r, joined_by_me: true }))]
      .filter((r) => !r.cancelled)
      // A host keeps a finished run for a week, to tick who ran.
      .map((r) => ({ ...r, at: nextAt(r) ?? (r.hosting && Date.now() - Date.parse(r.starts_at) < 7 * 864e5 ? Date.parse(r.starts_at) : null) }))
      .filter((r) => r.at !== null).sort((a, b) => a.at - b.at));
  }, [user]);

  useEffect(() => { if (ready) load(); }, [ready, load]);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('run')) setSel(p.get('run'));
    if (p.get('tab') === 'mine') setTab('mine');
    if (p.get('new')) setWant({ open: true, race: p.get('race') || null, eat: p.has('eat') });
  }, []);
  // Start on the runner's own city when it is one we list.
  useEffect(() => { if (!fixedCity && RUN_CITIES.includes(myCity)) setCity((c) => c || myCity); }, [myCity, fixedCity]);
  const show = (id) => {
    setSel(id);
    window.history.replaceState(null, '', id ? `?run=${id}` : window.location.pathname);
  };

  // Saturday or Sunday in India, whatever the visitor's own time zone.
  const weekend = (t) => [0, 6].includes(new Date(t + 198e5).getUTCDay());
  // Ride mode lists rides and nothing else; run mode never shows a ride.
  const openRows = useMemo(() => (open || []).filter((r) => (club ? byClub(r, club) : (r.kind === 'ride') === ride)).filter((r) => (when === 'shakeout' && !fixedCity
    ? !!r.race_slug // runners travel for races: show these everywhere
    : (!city || r.city === city) && (when === 'all' || (when === 'shakeout' ? !!r.race_slug : when === 'birthday' ? r.kind === when : weekend(r.at) === (when === 'weekend'))))), [open, city, when, fixedCity, ride, club]);
  const known = sel ? [...mine, ...(open || [])].find((r) => r.id === sel) : null;
  const add = (preset = { open: tab === 'open' }) => {
    if (user) return setForm(preset);
    setWant(null);
    // The ask goes in the address while the runner signs in. Strava sign-in
    // comes back to this address, and the form then opens by itself.
    window.history.replaceState(null, '', `?new=1${preset.race ? `&race=${encodeURIComponent(preset.race)}${preset.eat ? '&eat=1' : ''}` : ''}`);
    setSignIn(true);
  };
  const asked = () => !!new URLSearchParams(window.location.search).get('new');

  // Arrived from "Host a run" or "Host a shakeout": open the form, or sign-in first.
  useEffect(() => {
    if (!want || !ready || !today) return;
    setWant(null);
    if (!user) return setSignIn(true);
    setForm(want);
    // Asked and answered: a reload must not open the form again.
    if (asked()) window.history.replaceState(null, '', window.location.pathname);
  }, [want, ready, user, today]);

  if (!enabled) {
    return <div className="card card-pad"><p className="muted">Daily runs are being switched on. Check back soon.</p></div>;
  }
  const none = when === 'weekend' ? 'this weekend' : when === 'weekday' ? 'on weekdays' : 'yet';

  return (
    <>
      {!ride && !club && shakeRaces.length > 0 && (
        <section className="shake-strip" aria-label="Shakeout runs">
          <b>Race week</b>
          <p>Host a shakeout run for {shakeRaces.length === 1 ? shakeRaces[0].name : 'a race coming up'}. Pick a spot; the rest is filled in.</p>
          <div className="picks">
            {shakeRaces.slice(0, 6).map((x) => <button key={x.slug} onClick={() => add({ open: true, race: x.slug })}><Icon name="plus" size={14} />{x.name}</button>)}
          </div>
        </section>
      )}
      <div className="cal runs">
        <div className="cal-filters">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'open'} className={tab === 'open' ? 'on' : ''} onClick={() => setTab('open')}>{ride ? 'Open rides' : 'Open runs'}</button>
            <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>{ride ? 'Mine' : 'My runs'}{mine.length > 0 && <span className="count">{mine.length}</span>}</button>
          </div>
          {tab === 'open' && (
            <div className="seg" role="group" aria-label="Days">
              {[['all', 'Any day'], ['weekday', 'Weekdays'], ['weekend', 'Weekend'], ...(ride || club ? [] : [['shakeout', 'Race week'], ['birthday', 'Birthdays']])].map(([k, label]) => (
                <button key={k} className={when === k ? 'on' : ''} aria-pressed={when === k} onClick={() => setWhen(k)}>{label}</button>
              ))}
            </div>
          )}
          {tab === 'open' && !fixedCity && when !== 'shakeout' && (
            <select className="select" value={city} onChange={(e) => setCity(e.target.value)} aria-label="City">
              <option value="">All cities</option>
              {RUN_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
          <button className="btn primary push" onClick={() => add()}><Icon name="plus" />{ride ? 'Host a ride' : 'Host a run'}</button>
        </div>
        <div className="list" role="tabpanel">
          {failed && (tab === 'open' || user) && (
            <div className="empty-state" role="alert"><p>Could not load {ride ? 'rides' : 'runs'}. Check your connection.</p><button className="btn small" onClick={load}>Try again</button></div>
          )}
          {tab === 'open' && !(failed && open === null) && (open === null
            ? <div className="empty-state loading"><p>Loading runs…</p></div>
            : <RunList rows={openRows} onOpen={show} empty={<><p>{when === 'shakeout' ? 'Nothing for race week yet' : when === 'birthday' ? 'No birthday runs yet' : `No open ${ride ? 'rides' : 'runs'} ${none}`}{club ? ` for ${club.name}` : city && (when !== 'shakeout' || fixedCity) ? ` in ${city}` : ''}.</p><button className="btn small" onClick={() => add({ open: true })}>Host the first one</button></>} />)}
          {tab === 'mine' && !(failed && user && !mine.length) && (!user
            ? <div className="pad signin-inline"><SignInForm intro="Sign in to plan runs and link them to your calendar." /></div>
            : <RunList rows={mine} onOpen={show} empty={<><p>Nothing planned.</p><button className="btn small" onClick={() => add({ open: false })}>Add a run</button></>} />)}
        </div>
      </div>
      {tab === 'mine' && user && <Met />}
      {tab === 'mine' && user && <CalendarLink />}
      {/* The one door to rides. Everything else on the site is about running. */}
      {!club && <p className="mode-link">
        <button type="button" onClick={() => setMode(ride ? 'run' : 'ride')} aria-pressed={ride}>
          {ride ? 'Back to runs' : 'On a bike? Ride mode'}
        </button>
      </p>}

      <Sheet open={!!sel} onClose={() => show(null)} title={known?.title || (ride ? 'Ride' : 'Run')}>
        {sel && <RunDetail key={sel} id={sel} known={known} raceNames={raceNames} onClose={() => show(null)} onChanged={load}
          onEdit={(r) => { show(null); setForm(r); }} />}
      </Sheet>
      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? (form.kind === 'ride' ? 'Edit ride' : 'Edit run') : form?.race ? (form.eat ? 'Host breakfast' : 'Host a shakeout run') : ride ? 'New ride' : 'New run'}>
        {form && <RunForm ride={form.id ? form.kind === 'ride' : ride} run={form.id ? form : null} races={shakeRaces} preset={form.id ? null : { ...form, race: shakeRaces.some((x) => x.slug === form.race) ? form.race : null, city: fixedCity, club }}
          onDone={(saved) => { const fresh = !form.id; setForm(null); if (saved) { setTab('mine'); load(); if (fresh && saved.visibility === 'open') setInvite(saved); } }} />}
      </Sheet>
      <Sheet open={!!invite} onClose={() => setInvite(null)} title={invite?.kind === 'breakfast' ? 'Your breakfast is live' : invite?.kind === 'ride' ? 'Your ride is live' : 'Your run is live'}>
        {invite && (
          <div className="run-detail">
            <p className="muted">Send it to your {invite.kind === 'ride' ? 'riding' : 'running'} group. Friends join in one tap.</p>
            <Invite r={invite} at={Date.parse(invite.starts_at)} title={invite.title} />
            <button className="btn block" onClick={() => setInvite(null)}>Done</button>
          </div>
        )}
      </Sheet>
      <Sheet open={signIn} onClose={() => { setSignIn(false); if (asked()) window.history.replaceState(null, '', window.location.pathname); }} title={ride ? 'Sign in to add a ride' : 'Sign in to add a run'}>
        <SignInForm intro={`${ride ? 'Rides' : 'Runs'} are saved to your account. Private unless you open them.`} />
      </Sheet>
    </>
  );
}
