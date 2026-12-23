'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { dayKey, duration, RUN_CITIES, dayBefore, MAP_LINK, clockOf, dowOf, atIST, awayFromIST, HOST_NEEDS, friendly } from '@/lib/runs';
import { useSession } from '@/components/account/Session';
import useHoneypot from '@/components/ui/useHoneypot';
import Icon from '@/components/ui/Icon';

const DURATIONS = [30, 45, 60, 75, 90, 120, 150, 180, 240];
// How long a group outing lasts, worked out from its distance so the host need
// not say: an easy group pace, plus a quarter hour to gather and chat.
export const autoMinutes = (km, kind) => {
  const m = Number(km) * (kind === 'ride' ? 3 : 7.5) + 15;
  return km > 0 ? DURATIONS.find((d) => d >= m) || 240 : null;
};
// The runs people host most, each one tap from ready. open and capacity
// set the switch and the limit; line is the first word in Details.
const TEMPLATES = [
  ['Community run', { distance_km: 5, duration_min: 60, open: true, capacity: '', line: 'All paces welcome' }],
  ['Run with partners', { distance_km: 8, duration_min: 75, open: true, capacity: 4, line: 'Looking for running partners' }],
  ['Long run', { distance_km: 16, duration_min: 150, open: true, capacity: '', line: 'No one left behind' }],
];
const RIDES = [
  ['Easy ride', { distance_km: 30, duration_min: 90 }],
  ['Long ride', { distance_km: 80, duration_min: 240 }],
  ['Hill ride', { distance_km: 40, duration_min: 150 }],
  ['Coffee ride', { distance_km: 25, duration_min: 90 }],
];
// A birthday run: the host fills in the distance, often their age in km.
const BIRTHDAY = ['Birthday run', { distance_km: '', duration_min: 60 }];
const TIMES = [['05:30', '5:30 am'], ['06:00', '6:00 am'], ['06:30', '6:30 am'], ['07:00', '7:00 am'], ['18:30', '6:30 pm']];
const LINES = ['All paces welcome', 'Come alone, leave with friends', 'No one left behind', 'Beginners welcome', 'Bring water', 'Coffee after'];
const RIDE_LINES = ['No-drop ride', 'Helmet needed', 'Lights for the dark', 'Bring a spare tube', 'Coffee after'];
const EAT_LINES = ['Come alone, leave with friends', 'Friends and family welcome', 'Bring your medal'];
const BDAY_LINES = ['My age in km', 'Run any part of it', 'All paces welcome', 'Cake after'];
// Today, tomorrow and the coming weekend, as quick picks.
function quickDays() {
  const now = Date.now(), out = [['Today', dayKey(now)], ['Tomorrow', dayKey(now + 864e5)]];
  for (let i = 2; i < 8; i++) {
    const t = now + i * 864e5;
    if (dowOf(t) === 6) out.push(['Sat', dayKey(t)]);
    if (dowOf(t) === 0) out.push(['Sun', dayKey(t)]);
  }
  return out;
}

// A half-filled form survives a stray tap outside the sheet: it is kept for
// this tab until the run is saved or the runner starts again.
const DRAFT_KEY = 'runcal:run-draft';
const DRAFT_FOR = 12 * 36e5;
function readDraft(key) {
  try {
    const v = JSON.parse(sessionStorage.getItem(DRAFT_KEY) || 'null');
    if (v && v.key === key && Date.now() - v.at < DRAFT_FOR && v.f && typeof v.f === 'object') return v.f;
  } catch {}
  return null;
}
const dropDraft = () => { try { sessionStorage.removeItem(DRAFT_KEY); } catch {} };

// races: races whose shakeout window is open now. preset: { race } starts a shakeout.
export default function RunForm({ run, races = [], preset, onDone, ride = false }) {
  const { say, city: myCity, profile } = useSession();
  const { field, isBot } = useHoneypot();
  const start = run ? Date.parse(run.starts_at) : Date.now() + 864e5;
  const club = preset?.club;
  // A shakeout the day before the race, or breakfast after it.
  const shake = (slug, eat = false) => {
    const race = races.find((x) => x.slug === slug);
    if (!race) return null;
    const today = dayKey(Date.now());
    if (eat) return { kind: 'breakfast', race_slug: slug, title: `Breakfast after ${race.name}`.slice(0, 80), date: race.date, time: '10:00', distance_km: '', duration_min: 60, open: true, repeats_weekly: false, city: race.city };
    return { kind: 'shakeout', race_slug: slug, title: `${race.name} shakeout run`.slice(0, 80), date: dayBefore(race.date) < today ? today : dayBefore(race.date),
      time: '06:30', distance_km: 5, duration_min: 45, open: true, repeats_weekly: false, city: race.city };
  };
  // What a new form starts as, and the same form as the runner left it.
  const draftKey = run ? null : `${ride ? 'ride' : 'run'}:${preset?.race || ''}${preset?.eat ? '+eat' : ''}:${preset?.city || ''}:${preset?.open ? 'open' : 'own'}:${club?.slug || ''}`;
  const fresh = () => ({
    kind: run?.kind || (ride ? 'ride' : 'run'), race_slug: run?.race_slug || '',
    title: run?.title || '', date: dayKey(start),
    time: run ? clockOf(start) : '06:00',
    duration_min: run?.duration_min || 60, repeats_weekly: run?.repeats_weekly || false,
    distance_km: run?.distance_km ?? '',
    open: run ? run.visibility === 'open' : !!preset?.open, city: run?.city || preset?.city || (RUN_CITIES.includes(myCity) ? myCity : ''), meeting_point: run?.meeting_point || '',
    map_url: run?.map_url || '', capacity: run?.capacity ?? '', notes: run?.notes || (!run && club?.notes) || '', hosted_by: run?.hosted_by || (!run && club?.name) || '',
    ...(!run && preset?.race ? shake(preset.race, preset.eat) : {}),
  });
  const boot = useRef(null);
  if (boot.current === null) {
    const init = fresh();
    let kept = draftKey ? readDraft(draftKey) : null;
    // A shakeout draft for a race whose window has shut is no use to anyone.
    if (kept?.race_slug && !races.some((x) => x.slug === kept.race_slug)) kept = null;
    boot.current = {
      blank: JSON.stringify(init), kept: !!kept,
      // A draft whose day has gone by keeps its words and takes the new day.
      f: kept ? { ...init, ...kept, date: kept.date >= dayKey(Date.now()) ? kept.date : init.date } : init,
    };
  }
  const [f, setF] = useState(boot.current.f);
  const [resumed, setResumed] = useState(boot.current.kept);
  useEffect(() => {
    if (!draftKey) return;
    try {
      if (JSON.stringify(f) === boot.current.blank) sessionStorage.removeItem(DRAFT_KEY);
      else sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ key: draftKey, at: Date.now(), f }));
    } catch {}
  }, [f, draftKey]);
  const startAgain = () => { dropDraft(); setResumed(false); setErr(''); setF(JSON.parse(boot.current.blank)); };
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [pin, setPin] = useState('');
  const set = (k) => (e) => { setErr(''); setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }); };
  // The length follows the distance until the host picks one himself.
  const [ownLength, setOwnLength] = useState(!!run);
  const setKm = (e) => { setErr(''); const km = e.target.value; setF({ ...f, distance_km: km, ...(!ownLength && autoMinutes(km, f.kind) ? { duration_min: autoMinutes(km, f.kind) } : {}) }); };
  const isEat = f.kind === 'breakfast';
  const isShake = f.kind === 'shakeout' || isEat; // tied to a race: its city, always open, never weekly
  const race = isShake ? races.find((x) => x.slug === f.race_slug) : null;
  const days = useMemo(quickDays, []);

  const locate = () => {
    if (!navigator.geolocation) return setPin('This browser cannot share a location. Paste a map link instead.');
    setPin('Finding you…');
    navigator.geolocation.getCurrentPosition(
      (p) => { setF((x) => ({ ...x, map_url: `https://www.google.com/maps?q=${p.coords.latitude.toFixed(5)},${p.coords.longitude.toFixed(5)}` })); setPin('Pinned where you are standing.'); },
      () => setPin('Could not get your location. Paste a map link instead.'),
      { enableHighAccuracy: true, timeout: 10000 },
    );
  };
  const paste = async () => {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (MAP_LINK.test(t)) { setF((x) => ({ ...x, map_url: t })); setPin(''); } else setPin('The clipboard has no Google Maps link. Copy one from Google Maps first.');
    } catch { setPin('Could not read the clipboard. Long-press the box and paste.'); }
  };
  const addLine = (line) => setF((x) => (x.notes.includes(line) ? x : { ...x, notes: [x.notes.trim().replace(/\.$/, ''), line].filter(Boolean).join('. ').slice(0, 500) }));

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    // Only the hidden field counts here. The runner is signed in and the database
    // limits how many runs a day one account may post, while a quick thumb on a
    // template, or a draft picked up again, is ready to send in under a second.
    if (!run && isBot(false)) { onDone(); return; }
    const at = atIST(f.date, f.time);
    if (Number.isNaN(at.getTime())) return setErr('Pick a date and a time.');
    if (f.map_url.trim() && !MAP_LINK.test(f.map_url.trim())) return setErr('That is not a Google Maps link. In Google Maps tap Share, then Copy link, and paste it here.');
    if (f.open && !f.meeting_point.trim()) return setErr('Say where to meet.');
    if (f.open && !isShake && !f.city) return setErr('Pick a city.');
    if (isShake && !race && !run) return setErr('Pick the race this is for.');
    // An open run that has already started is listed nowhere and nobody can join it.
    if (!run && f.open && !f.repeats_weekly && at.getTime() < Date.now()) return setErr('That start time has already passed. Pick a later time, or another day.');
    // Opening a run to others needs Strava and Instagram; the database checks it too.
    setBusy(true); // before the first wait: a second tap must not host a second run
    if (f.open && (!run || run.visibility !== 'open')) {
      const { data: sc, error } = await supabase.from('strava_connections').select('revoked').maybeSingle();
      // A check that could not be made is left to the database.
      if (!error && (!sc || sc.revoked || !profile?.instagram)) { setBusy(false); return setErr(HOST_NEEDS); }
    }
    const row = {
      title: f.title.trim(), starts_at: at.toISOString(), duration_min: Number(f.duration_min), repeats_weekly: isShake ? false : f.repeats_weekly,
      distance_km: f.distance_km === '' ? null : Number(f.distance_km),
      visibility: f.open ? 'open' : 'private', city: f.city.trim() || null, meeting_point: f.meeting_point.trim() || null,
      map_url: f.map_url.trim() || null, capacity: f.capacity === '' ? null : Number(f.capacity), notes: f.notes.trim() || null,
      hosted_by: f.open && f.hosted_by.trim() ? f.hosted_by.trim() : null,
    };
    if (!run) Object.assign(row, { kind: f.kind, race_slug: isShake ? f.race_slug : null });
    const q = run ? supabase.from('runs').update(row).eq('id', run.id) : supabase.from('runs').insert(row);
    const { data, error } = await q.select().single();
    setBusy(false);
    if (error) return setErr(friendly(error.message));
    if (!run) dropDraft();
    const what = isEat ? 'breakfast' : f.kind === 'ride' ? 'ride' : 'run';
    say(run ? 'Saved.' : f.open ? `Your ${what} is live.` : `Added. Only you can see this ${what}.`);
    onDone(data);
  };

  return (
    <form className="form run-form" onSubmit={submit}>
      {resumed && <p className="resumed">Picked up where you left off. <button type="button" className="linkish" onClick={startAgain}>Start again</button></p>}
      {!run && (
        <div className="picks" role="group" aria-label="Kind of run">
          {!ride && <button type="button" className={isShake && !isEat ? 'on' : ''} onClick={() => (races.length ? setF({ ...f, ...shake(f.race_slug || races[0].slug) }) : setErr('Shakeouts open in the two weeks before a big race. None is that close yet.'))}>Shakeout</button>}
          {!ride && races.length > 0 && <button type="button" className={isEat ? 'on' : ''} onClick={() => setF({ ...f, ...shake(f.race_slug || races[0].slug, true) })}>Breakfast after a race</button>}
          {(club?.rides ? club.rides.map((x) => [x, {}]) : ride ? RIDES : TEMPLATES).map(([name, t]) => (
            <button type="button" key={name} className={!isShake && f.title === name ? 'on' : ''}
              onClick={() => { const { line, ...rest } = t; setF({ ...f, ...rest, notes: !f.notes || TEMPLATES.some(([, x]) => x.line === f.notes) ? line || '' : f.notes, kind: ride ? 'ride' : 'run', race_slug: '', title: name, city: isShake ? '' : f.city }); }}>{name}</button>
          ))}
          {!ride && (
            <button type="button" className={f.kind === 'birthday' ? 'on' : ''}
              onClick={() => setF({ ...f, ...BIRTHDAY[1], kind: 'birthday', race_slug: '', title: BIRTHDAY[0], open: true, repeats_weekly: false, city: isShake ? '' : f.city })}>Birthday run</button>
          )}
        </div>
      )}
      {isShake && !run && (
        <label className="field">For which race
          <select value={f.race_slug} onChange={(e) => setF({ ...f, ...shake(e.target.value, isEat) })}>
            {races.map((x) => <option key={x.slug} value={x.slug}>{x.name}</option>)}
          </select>
          <small>{isEat ? 'A table near the finish, for anyone who ran.' : 'A short, easy run in the days before the race. Open to everyone running it.'}</small>
        </label>
      )}
      <label className="field">Name<input required minLength={2} maxLength={80} value={f.title} onChange={set('title')} placeholder={f.kind === 'ride' ? 'Sunday long ride' : f.kind === 'birthday' ? 'My 30th birthday run' : 'Saturday long run'} /></label>

      <div className="field"><span>When{awayFromIST() && <small> India time</small>}</span>
        <div className="picks">
          {!isEat && days.filter(([, d]) => !race || d <= race.date).map(([label, d]) => <button type="button" key={label} className={f.date === d ? 'on' : ''} onClick={() => setF({ ...f, date: d })}>{label}</button>)}
          <input type="date" required aria-label="Date" value={f.date} readOnly={isEat} max={race?.date} onChange={set('date')} />
        </div>
        <div className="picks">
          {!isEat && TIMES.map(([v, label]) => <button type="button" key={v} className={f.time === v ? 'on' : ''} onClick={() => setF({ ...f, time: v })}>{label}</button>)}
          <input type="time" required aria-label="Start time" value={f.time} onChange={set('time')} />
        </div>
      </div>

      {!isShake && <label className="switch"><input type="checkbox" checked={f.open} onChange={set('open')} /><span>Open to other runners<small>{f.open ? 'Anyone can see this run and join it.' : 'Off: only you see this run.'}</small></span></label>}

      <div className="field"><span>Where</span>
        <div className="form-grid where">
          <input maxLength={120} required={f.open} aria-label="Meeting point" value={f.meeting_point} onChange={set('meeting_point')} placeholder="Meeting point" />
          {isShake ? <input aria-label="City" value={f.city} readOnly />
            : (
              <select aria-label="City" required={f.open} value={f.city} onChange={set('city')}>
                <option value="">City</option>
                {[...new Set([...RUN_CITIES, ...(f.city && !f.open ? [f.city] : [])])].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            )}
        </div>
        <div className="map-block">
          <span><Icon name="pin" size={14} />Google Maps link<em>optional</em></span>
          <input type="url" inputMode="url" aria-label="Google Maps link" value={f.map_url} onChange={set('map_url')} placeholder="Paste the link from Google Maps" />
          <div className="picks">
            <button type="button" onClick={paste}><Icon name="copy" size={14} />Paste</button>
            <a className="pick" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([f.meeting_point, f.city, 'India'].filter(Boolean).join(', '))}`} target="_blank" rel="noopener noreferrer"><Icon name="ext" size={14} />Find it in Google Maps</a>
            <button type="button" onClick={locate}><Icon name="pin" size={14} />I am there now</button>
            {f.map_url && <button type="button" onClick={() => setF({ ...f, map_url: '' })}>Clear</button>}
          </div>
          <small>{pin || 'In Google Maps: open the spot, tap Share, Copy link. With no link, the Map button searches for the meeting point.'}</small>
        </div>
        {f.open && <small>A public place, never a home address.</small>}
      </div>

      {f.open && (
        <label className="field"><span>Hosted by <small>optional</small></span>
          <input maxLength={80} value={f.hosted_by} onChange={set('hosted_by')} placeholder="Your run club, or two clubs together" />
        </label>
      )}

      <div className="field"><span>Details <small>optional</small></span>
        <textarea maxLength={500} aria-label="Details" value={f.notes} onChange={set('notes')} placeholder="Anything runners should know: pace, route, parking. Or tap below." />
        <div className="picks">
          {(club?.lines || (f.kind === 'ride' ? RIDE_LINES : f.kind === 'birthday' ? BDAY_LINES : isEat ? EAT_LINES : LINES)).map((l) => <button type="button" key={l} className={f.notes.includes(l) ? 'on' : ''} onClick={() => addLine(l)}>{l}</button>)}
        </div>
      </div>

      {!isEat && <label className="field"><span>Distance, km <small>optional</small></span><input type="number" inputMode="decimal" min="0.5" max="200" step="0.1" value={f.distance_km} onChange={setKm} placeholder={f.kind === 'birthday' ? 'Your age?' : f.kind === 'ride' ? '40' : '10'} /></label>}

      <details className="more-opts" open={!!(run && (run.capacity || run.repeats_weekly))}>
        <summary>More options <small>about {duration(Number(f.duration_min))}{f.open ? `, ${f.capacity ? `up to ${f.capacity}` : 'no limit'}` : ''}</small></summary>
        <label className="field"><span>Lasts about <small>for calendars; set from the distance</small></span>
          <select value={f.duration_min} onChange={(e) => { setOwnLength(true); set('duration_min')(e); }}>{DURATIONS.map((d) => <option key={d} value={d}>{duration(d)}</option>)}</select>
        </label>
        {f.open && <label className="field">Most runners<input type="number" inputMode="numeric" min="2" max="500" value={f.capacity} onChange={set('capacity')} placeholder="No limit" /></label>}
        {!isShake && <label className="switch"><input type="checkbox" checked={f.repeats_weekly} onChange={set('repeats_weekly')} /><span>Repeat every week</span></label>}
      </details>
      {field}
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn primary block" disabled={busy}>{run ? 'Save changes' : isEat ? 'Host breakfast' : f.kind === 'ride' ? (f.open ? 'Host this ride' : 'Add ride') : f.open ? 'Host this run' : 'Add run'}</button>
    </form>
  );
}
