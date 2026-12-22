'use client';
// Daily runs: your own runs, private unless you open them, and open group
// runs anyone can join. Lists load live; nothing here is built ahead of time.
import People from '@/components/ui/People';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { nextAt, km, timeOf, dayKey, dayLabel, weekday, longWhen, duration, runIcs, RUN_CITIES, shakeoutOpen, dayBefore, runUrl, mapLink, MAP_LINK, inviteText, clockOf, dowOf, atIST, awayFromIST } from '@/lib/runs';
import { todayIST } from '@/lib/dates';
import { useMode } from '@/lib/mode';
import { useSession } from '@/components/account/Session';
import { byClub } from '@/lib/clubs';
import { SignInForm, Sheet } from '@/components/account/SignIn';
import useHoneypot from '@/components/ui/useHoneypot';
import Icon from '@/components/ui/Icon';
import { celebrate } from '@/lib/fx';

const DURATIONS = [30, 45, 60, 75, 90, 120, 150, 180, 240];
// How long a group outing lasts, worked out from its distance so the host need
// not say: an easy group pace, plus a quarter hour to gather and chat.
export const autoMinutes = (km, kind) => {
  const m = Number(km) * (kind === 'ride' ? 3 : 7.5) + 15;
  return km > 0 ? DURATIONS.find((d) => d >= m) || 240 : null;
};
const HOST_NEEDS = 'To host an open run, connect Strava and add your Instagram on your account page, so runners know who is hosting.';
const friendly = (m = '') =>
  /host_needs_strava_instagram/.test(m) ? HOST_NEEDS
    : /full/.test(m) ? 'This run is full.'
    : /cancelled/.test(m) ? 'This run was cancelled.'
      : /over/.test(m) ? 'This run is over.'
        : /too many/.test(m) ? 'That is a lot of runs for one day. Try again tomorrow.'
          : /shakeout: opens/.test(m) ? 'Shakeout runs open two weeks before race day.'
            : /shakeout: flagship/.test(m) ? 'Shakeout runs are for flagship races only.'
            : /breakfast:/.test(m) ? 'Breakfast is on race day.'
            : /shakeout:/.test(m) ? 'A shakeout run happens in the two weeks before race day.'
              : /start time:/.test(m) ? 'That start time has already passed. Pick a later time, or another day.'
              : /open runs:/.test(m) ? 'Pick one of the listed cities for an open run.'
          : /runs_check|check constraint/.test(m) ? 'Check the details: no links in the text, and an open run needs a meeting point.'
            : /map_url/.test(m) ? 'The map link must be a Google Maps or OpenStreetMap link.'
              : 'That did not work. Try again.';

function Tags({ r }) {
  return (
    <span className="run-tags">
      {r.kind === 'shakeout' && <span className="dist shake">Shakeout</span>}
      {r.kind === 'breakfast' && <span className="dist shake">Breakfast</span>}
      {r.kind === 'birthday' && <span className="dist bday">Birthday</span>}
      {r.kind === 'ride' && <span className="dist ride">Ride</span>}
      {r.distance_km != null && <span className="dist">{km(r.distance_km)}</span>}
      {r.repeats_weekly && <span className="dist"><Icon name="repeat" size={11} />Weekly</span>}
    </span>
  );
}

function RunRow({ r, onOpen, i }) {
  const where = [r.meeting_point, r.city].filter(Boolean).join(' · ');
  return (
    <button className="run" style={{ '--i': i }} onClick={() => onOpen(r.id)}>
      <span className="run-time">{timeOf(r.at)}</span>
      <span className="run-main">
        <span className="run-title">{r.title}{r.visibility === 'private' && <Icon name="lock" size={13} className="run-lock" />}</span>
        {where && <span className="row-sub">{where}</span>}
        {r.hosted_by && <span className="row-sub by">Hosted by {r.hosted_by}</span>}
        <Tags r={r} />
      </span>
      <span className="run-side">
        {r.hosting ? <span className="reg reg-opens">Yours</span> : r.joined_by_me ? <span className="reg reg-open">Going</span> : null}
        {r.visibility !== 'private' && r.joined > 0 && <small>{r.joined} joined</small>}
        {r.visibility !== 'private' && r.volunteers > 0 && <small>{r.volunteers} helping</small>}
      </span>
    </button>
  );
}

export function RunList({ rows, onOpen, empty }) {
  const days = useMemo(() => {
    const m = new Map();
    for (const r of rows) { const k = dayKey(r.at); if (!m.has(k)) m.set(k, []); m.get(k).push(r); }
    return [...m.entries()];
  }, [rows]);
  if (!rows.length) return <div className="empty-state">{empty}</div>;
  let i = 0; // the place in the whole list, for the stagger
  return days.map(([k, list]) => (
    <section key={k} aria-label={dayLabel(list[0].at)}>
      <h3 className="month-head">{dayLabel(list[0].at)}</h3>
      {list.map((r) => <RunRow key={r.id} r={r} onOpen={onOpen} i={i++} />)}
    </section>
  ));
}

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

// Invite friends: the message is ready, the runner only picks who gets it.
export function Invite({ r, at, title = 'Invite friends' }) {
  const { say } = useSession();
  const url = runUrl(r);
  const text = inviteText(r, at, url);
  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: r.title, text });
      else { await navigator.clipboard.writeText(text); say('Invite copied.'); }
    } catch {}
  };
  return (
    <div className="invite">
      <b>{title}</b>
      <div className="actions-2">
        <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" />WhatsApp</a>
        <button type="button" className="btn" onClick={share}><Icon name="share" />Share</button>
      </div>
      <button type="button" className="btn ghost small" onClick={async () => { try { await navigator.clipboard.writeText(url); say('Link copied.'); } catch {} }}><Icon name="copy" />Copy link</button>
    </div>
  );
}

// races: races whose shakeout window is open now. preset: { race } starts a shakeout.
export function RunForm({ run, races = [], preset, onDone, ride = false }) {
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
    if (f.open && (!run || run.visibility !== 'open')) {
      const { data: sc } = await supabase.from('strava_connections').select('revoked').maybeSingle();
      if (!sc || sc.revoked || !profile?.instagram) return setErr(HOST_NEEDS);
    }
    const row = {
      title: f.title.trim(), starts_at: at.toISOString(), duration_min: Number(f.duration_min), repeats_weekly: isShake ? false : f.repeats_weekly,
      distance_km: f.distance_km === '' ? null : Number(f.distance_km),
      visibility: f.open ? 'open' : 'private', city: f.city.trim() || null, meeting_point: f.meeting_point.trim() || null,
      map_url: f.map_url.trim() || null, capacity: f.capacity === '' ? null : Number(f.capacity), notes: f.notes.trim() || null,
      hosted_by: f.open && f.hosted_by.trim() ? f.hosted_by.trim() : null,
    };
    if (!run) Object.assign(row, { kind: f.kind, race_slug: isShake ? f.race_slug : null });
    setBusy(true);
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

export function RunDetail({ id, known, raceNames = {}, onClose, onEdit, onChanged = () => {} }) {
  const { user, ready, say } = useSession();
  const [r, setR] = useState(known || null);
  const [missing, setMissing] = useState(false);
  const [people, setPeople] = useState([]);
  const [host, setHost] = useState(null);
  const [mine, setMine] = useState(known?.joined_by_me ? 'runner' : null);
  const [signIn, setSignIn] = useState(false);
  const [solo, setSolo] = useState(false);
  const [busy, setBusy] = useState(false);
  const [roster, setRoster] = useState([]);

  const hadKnown = useRef(!!known);
  hadKnown.current = !!known;

  // Each load is numbered and only the latest may paint: a slower, older answer
  // (asked before the runner signed in, or before they joined) must not land on
  // top of a newer one and bring back buttons that no longer apply.
  const turn = useRef(0);
  const load = useCallback(async () => {
    const mine = ++turn.current;
    const stale = () => mine !== turn.current;
    let row = null, lost = false;
    // A request that cannot leave throws; that is a connection problem, not a
    // run that has gone, and must not be reported as one.
    const get = (q) => q.then((x) => { if (x.error && !x.error.code) lost = true; return x.data; }, () => { lost = true; return null; });
    if (user) row = await get(supabase.from('runs').select('*').eq('id', id).maybeSingle());
    if (!row) row = await get(supabase.from('open_runs').select('*').eq('id', id).maybeSingle());
    if (stale()) return;
    if (!row) { setMissing(hadKnown.current ? false : lost ? 'lost' : true); return; }
    setMissing(false);
    setR({ visibility: 'open', ...row, at: nextAt(row) ?? Date.parse(row.starts_at), hosting: !!user && row.host_id === user.id });
    const [p, h, j] = await Promise.all([
      supabase.rpc('run_people', { p_run: id }), supabase.rpc('run_host_name', { p_run: id }),
      user ? supabase.from('run_joins').select('role').eq('run_id', id).eq('user_id', user.id) : { data: [] },
    ]).catch(() => [{}, {}, {}]);
    if (stale()) return;
    setPeople(p.data || []); setHost(h.data || null); setMine((j.data || [])[0]?.role || null);
    if (user && row.host_id === user.id) {
      const list = (await supabase.rpc('run_roster', { p_run: id }).then((x) => x, () => ({}))).data || [];
      if (!stale()) setRoster(list);
    }
  }, [id, user]);
  // Wait for the session: a runner's own private run is invisible until the
  // request carries their sign-in, and asking too early reports it as gone.
  useEffect(() => { if (ready) load(); }, [ready, load]);

  if (missing === 'lost') return <div className="empty-state" role="alert"><p>Could not load this run. Check your connection.</p><button className="btn small" onClick={load}>Try again</button></div>;
  if (missing) return <p className="muted">This run is private, cancelled or no longer on the calendar.</p>;
  if (!r) return <p className="muted">Loading…</p>;

  const act = async (fn, done) => {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) return say(friendly(error.message));
    say(done); await load(); onChanged();
  };
  const join = (role) => (e) => {
    if (!user) return setSignIn(true);
    const from = e.currentTarget;
    return act(async () => { const res = await supabase.from('run_joins').insert({ run_id: id, role, solo }); if (!res.error) celebrate(from); return res; },
      role === 'volunteer' ? 'Thank you. The host can see you are helping.' : 'You are in. Now bring a friend.');
  };
  const tick = async (p) => {
    const { data, error } = await supabase.from('run_joins').update({ attended: !p.attended }).eq('run_id', id).eq('user_id', p.user_id).select('run_id');
    if (error) return say('Could not save that.');
    if (!data?.length) return say('That runner has left this run.');
    setRoster((list) => list.map((x) => (x.user_id === p.user_id ? { ...x, attended: !p.attended } : x)));
  };
  const leave = () => act(() => supabase.from('run_joins').delete().eq('run_id', id).eq('user_id', user.id), 'You left this run.');
  const remove = async () => {
    if (!window.confirm(r.joined ? `Delete this run? ${r.joined} joined it.` : 'Delete this run?')) return;
    const { error } = await supabase.from('runs').delete().eq('id', id);
    if (error) return say(friendly(error.message));
    say('Run deleted.'); onChanged(); onClose();
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([runIcs(r, r.visibility === 'open' ? runUrl(r) : null)], { type: 'text/calendar' }));
    a.download = 'run.ics';
    // In the page while it is clicked, and the file kept until the browser has
    // had time to start the download: Safari drops one that is released at once.
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const isOpen = r.visibility === 'open';
  const helpers = r.volunteers || 0, runners = (r.joined || 0) - helpers;
  const full = r.capacity != null && runners >= r.capacity;
  const map = mapLink(r);

  return (
    <div className="run-detail">
      {r.race_slug && (
        <a className="shake-for" href={`/race/${r.race_slug}/`}><Icon name="trophy" size={14} />{r.kind === 'breakfast' ? 'Breakfast after' : 'Shakeout run for'} {raceNames[r.race_slug] || 'this race'}</a>
      )}
      <dl className="kv">
        <dt>When</dt><dd>{longWhen(r.at)} · {duration(r.duration_min)}{r.repeats_weekly && <> · every {weekday(r.at)}</>}</dd>
        {(r.meeting_point || r.city) && <><dt>Where</dt><dd>{[r.meeting_point, r.city].filter(Boolean).join(', ')}</dd></>}
        {r.distance_km != null && <><dt>Distance</dt><dd>{km(r.distance_km)}</dd></>}
        {(r.hosted_by || (host && !r.hosting)) && <><dt>Host</dt><dd>{[r.hosted_by, !r.hosting && host].filter(Boolean).join(' · ')}</dd></>}
        {isOpen
          ? <>
            <dt>{r.kind === 'breakfast' ? 'Coming' : r.kind === 'ride' ? 'Riding' : 'Running'}</dt><dd>{runners} joined{r.capacity != null && <> of {r.capacity}</>}</dd>
            {helpers > 0 && <><dt>Helping</dt><dd>{helpers} volunteer{helpers === 1 ? '' : 's'}</dd></>}
          </>
          : <><dt>Seen by</dt><dd>Only you</dd></>}
      </dl>
      {isOpen && <People list={people.map((p) => ({ ...p, tag: p.is_host ? 'Host' : p.role === 'volunteer' ? 'Helping' : p.solo ? 'Coming alone, say hi' : '' }))} label="Who is coming" />}
      {r.notes && <p className="note">{r.notes}</p>}
      <div className="actions">
        {!r.hosting && isOpen && (mine
          ? <button className="btn on" disabled={busy} onClick={leave}><Icon name="check" />{mine === 'volunteer' ? 'Helping' : 'Going'} · tap to leave</button>
          : <>
            <button className="btn primary" disabled={busy || full} onClick={join('runner')}>{full ? 'Full' : r.kind === 'breakfast' ? 'Join breakfast' : r.kind === 'ride' ? 'Join this ride' : 'Join this run'}</button>
            <label className="check"><input type="checkbox" checked={solo} onChange={(e) => setSolo(e.target.checked)} /><span>I’m coming alone<small className="muted"> · others coming will know to say hi, if you show yourself</small></span></label>
            {r.kind !== 'breakfast' && <button className="btn" disabled={busy} onClick={join('volunteer')}><Icon name="users" />Volunteer to help<small>water, photos, pacing, sweeping</small></button>}
          </>)}
        {isOpen && <Invite r={r} at={r.at} title={r.hosting ? (r.kind === 'breakfast' ? 'Fill the table: invite runners' : r.kind === 'ride' ? 'Fill your ride: invite riders' : r.kind === 'birthday' ? 'Invite friends to your birthday run' : 'Fill your run: invite runners') : mine ? 'Bring a friend' : 'Ask friends to join'} />}
        <div className="actions-2">
          {map ? <a className="btn" href={map} target="_blank" rel="noopener noreferrer"><Icon name="pin" />Map</a> : <span />}
          <button className="btn" onClick={download}><Icon name="cal" />Add to calendar</button>
        </div>
        {r.hosting && isOpen && Date.parse(r.starts_at) <= Date.now() && roster.length > 0 && (
          <div className="roster">
            <b>{r.kind === 'breakfast' ? 'Who came?' : 'Who ran?'}</b>
            <small>Tick who showed up. You can then find each other again under My runs.</small>
            <div className="picks">
              {roster.map((p) => (
                <button key={p.user_id} className={p.attended ? 'on' : ''} aria-pressed={p.attended} onClick={() => tick(p)}>
                  {p.attended && <Icon name="check" size={14} />}{p.name}{p.role === 'volunteer' ? ' (helping)' : ''}
                </button>
              ))}
            </div>
          </div>
        )}
        {(r.hosting || !isOpen) && onEdit && (
          <div className="actions-2">
            <button className="btn" onClick={() => onEdit(r)}><Icon name="edit" />Edit</button>
            <button className="btn danger" onClick={remove}>Delete run</button>
          </div>
        )}
      </div>
      <Sheet open={signIn} onClose={() => setSignIn(false)} title="Sign in to join">
        <SignInForm intro="Sign in and you are one tap from joining. The host sees your first name." />
      </Sheet>
    </div>
  );
}

// Runners the host ticked at the same runs as you, so a good chat at a run is not the last one.
function Met() {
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

function CalendarLink() {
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
    if (o.error) { setFailed(true); return; }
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
          {tab === 'open' && failed && (
            <div className="empty-state" role="alert"><p>Could not load {ride ? 'rides' : 'runs'}. Check your connection.</p><button className="btn small" onClick={load}>Try again</button></div>
          )}
          {tab === 'open' && !(failed && open === null) && (open === null
            ? <div className="empty-state loading"><p>Loading runs…</p></div>
            : <RunList rows={openRows} onOpen={show} empty={<><p>{when === 'shakeout' ? 'Nothing for race week yet' : when === 'birthday' ? 'No birthday runs yet' : `No open ${ride ? 'rides' : 'runs'} ${none}`}{club ? ` for ${club.name}` : city && (when !== 'shakeout' || fixedCity) ? ` in ${city}` : ''}.</p><button className="btn small" onClick={() => add({ open: true })}>Host the first one</button></>} />)}
          {tab === 'mine' && (!user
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
