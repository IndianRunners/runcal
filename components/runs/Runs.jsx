'use client';
// Daily runs: your own runs, private unless you open them, and open group
// runs anyone can join. Lists load live; nothing here is built ahead of time.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { nextAt, paceRange, pace, parsePace, km, timeOf, dayKey, dayLabel, weekday, longWhen, duration, runIcs } from '@/lib/runs';
import { useSession } from '@/components/account/Session';
import { EmailForm, Sheet } from '@/components/account/SignIn';
import useHoneypot from '@/components/ui/useHoneypot';
import Icon from '@/components/ui/Icon';
import { celebrate } from '@/lib/fx';

const SITE = 'https://runcal.link';
const shareUrl = (id) => `${typeof window === 'undefined' ? SITE : window.location.origin}/runs/?run=${id}`;
const DURATIONS = [30, 45, 60, 75, 90, 120, 150, 180, 240];
const friendly = (m = '') =>
  /full/.test(m) ? 'This run is full.'
    : /cancelled/.test(m) ? 'This run was cancelled.'
      : /over/.test(m) ? 'This run is over.'
        : /too many/.test(m) ? 'That is a lot of runs for one day. Try again tomorrow.'
          : /runs_check|check constraint/.test(m) ? 'Check the details: no links in the text, and an open run needs a meeting point.'
            : /map_url/.test(m) ? 'The map link must be a Google Maps or OpenStreetMap link.'
              : 'That did not work. Try again.';

function Tags({ r }) {
  return (
    <span className="run-tags">
      {r.distance_km != null && <span className="dist">{km(r.distance_km)}</span>}
      {paceRange(r) && <span className="dist">{paceRange(r)}</span>}
      {r.repeats_weekly && <span className="dist"><Icon name="repeat" size={11} />Weekly</span>}
    </span>
  );
}

function RunRow({ r, onOpen }) {
  const where = [r.meeting_point, r.city].filter(Boolean).join(' · ');
  return (
    <button className="run" onClick={() => onOpen(r.id)}>
      <span className="run-time">{timeOf(r.at)}</span>
      <span className="run-main">
        <span className="run-title">{r.title}{r.visibility === 'private' && <Icon name="lock" size={13} className="run-lock" />}</span>
        {where && <span className="row-sub">{where}</span>}
        <Tags r={r} />
      </span>
      <span className="run-side">
        {r.hosting ? <span className="reg reg-opens">Yours</span> : r.joined_by_me ? <span className="reg reg-open">Going</span> : null}
        {r.visibility !== 'private' && r.joined > 0 && <small>{r.joined} joined</small>}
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
  return days.map(([k, list]) => (
    <section key={k} aria-label={dayLabel(list[0].at)}>
      <h3 className="month-head">{dayLabel(list[0].at)}</h3>
      {list.map((r) => <RunRow key={r.id} r={r} onOpen={onOpen} />)}
    </section>
  ));
}

function RunForm({ run, cities, onDone }) {
  const { say } = useSession();
  const { field, isBot } = useHoneypot();
  const start = run ? new Date(run.starts_at) : new Date(Date.now() + 864e5);
  const local = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const [f, setF] = useState({
    title: run?.title || '', date: local(start),
    time: run ? `${String(start.getHours()).padStart(2, '0')}:${String(start.getMinutes()).padStart(2, '0')}` : '06:00',
    duration_min: run?.duration_min || 60, repeats_weekly: run?.repeats_weekly || false,
    distance_km: run?.distance_km ?? '', pace_from: run?.pace_from_s ? pace(run.pace_from_s) : '', pace_to: run?.pace_to_s ? pace(run.pace_to_s) : '',
    open: run?.visibility === 'open', city: run?.city || '', meeting_point: run?.meeting_point || '',
    map_url: run?.map_url || '', capacity: run?.capacity ?? '', notes: run?.notes || '',
  });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setErr('');
    if (isBot()) { onDone(); return; }
    const at = new Date(`${f.date}T${f.time}`);
    if (Number.isNaN(at.getTime())) return setErr('Pick a date and a time.');
    const from = f.pace_from ? parsePace(f.pace_from) : null, to = f.pace_to ? parsePace(f.pace_to) : null;
    if ((f.pace_from && !from) || (f.pace_to && !to)) return setErr('Write pace as minutes:seconds per km, like 6:30.');
    if (f.open && !f.meeting_point.trim()) return setErr('An open run needs a meeting point.');
    const row = {
      title: f.title.trim(), starts_at: at.toISOString(), duration_min: Number(f.duration_min), repeats_weekly: f.repeats_weekly,
      distance_km: f.distance_km === '' ? null : Number(f.distance_km),
      pace_from_s: from && to ? Math.min(from, to) : from || to, pace_to_s: from && to ? Math.max(from, to) : null,
      visibility: f.open ? 'open' : 'private', city: f.city.trim() || null, meeting_point: f.meeting_point.trim() || null,
      map_url: f.map_url.trim() || null, capacity: f.capacity === '' ? null : Number(f.capacity), notes: f.notes.trim() || null,
    };
    setBusy(true);
    const q = run ? supabase.from('runs').update(row).eq('id', run.id) : supabase.from('runs').insert(row);
    const { error } = await q;
    setBusy(false);
    if (error) return setErr(friendly(error.message));
    say(run ? 'Run updated.' : f.open ? 'Your run is open for others to join.' : 'Run added. Only you can see it.');
    onDone(true);
  };

  return (
    <form className="form" onSubmit={submit}>
      <label className="field">What<input required minLength={2} maxLength={80} value={f.title} onChange={set('title')} placeholder="Saturday long run" /></label>
      <div className="form-grid">
        <label className="field">Date<input type="date" required value={f.date} onChange={set('date')} /></label>
        <label className="field">Start<input type="time" required value={f.time} onChange={set('time')} /></label>
        <label className="field">For
          <select value={f.duration_min} onChange={set('duration_min')}>{DURATIONS.map((d) => <option key={d} value={d}>{duration(d)}</option>)}</select>
        </label>
        <label className="field">Distance, km<input type="number" inputMode="decimal" min="0.5" max="200" step="0.1" value={f.distance_km} onChange={set('distance_km')} placeholder="10" /></label>
        <label className="field">Pace from, /km<input inputMode="numeric" value={f.pace_from} onChange={set('pace_from')} placeholder="6:00" /></label>
        <label className="field">Pace to, /km<input inputMode="numeric" value={f.pace_to} onChange={set('pace_to')} placeholder="6:45" /></label>
      </div>
      <label className="switch"><input type="checkbox" checked={f.repeats_weekly} onChange={set('repeats_weekly')} /><span>Repeat every week</span></label>
      <label className="switch"><input type="checkbox" checked={f.open} onChange={set('open')} /><span>Open to other runners<small>{f.open ? 'Anyone can see this run and join it.' : 'Off: only you see this run.'}</small></span></label>
      <div className="form-grid">
        <label className="field">Meeting point<input maxLength={120} required={f.open} value={f.meeting_point} onChange={set('meeting_point')} placeholder="Park main gate" />
          {f.open && <small>A public place. Never a home address.</small>}
        </label>
        <label className="field">City<input maxLength={60} list="run-cities" value={f.city} onChange={set('city')} placeholder="Pune" />
          <datalist id="run-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
      </div>
      {f.open && (
        <div className="form-grid">
          <label className="field">Map link<input type="url" value={f.map_url} onChange={set('map_url')} placeholder="Google Maps link" /></label>
          <label className="field">Most runners<input type="number" inputMode="numeric" min="2" max="500" value={f.capacity} onChange={set('capacity')} placeholder="No limit" /></label>
        </div>
      )}
      <label className="field">Notes<textarea maxLength={500} value={f.notes} onChange={set('notes')} placeholder="Route, what to bring" /></label>
      {field}
      {err && <p className="error" role="alert">{err}</p>}
      <button className="btn primary block" disabled={busy}>{run ? 'Save changes' : 'Add run'}</button>
    </form>
  );
}

function RunDetail({ id, known, onClose, onEdit, onChanged }) {
  const { user, say } = useSession();
  const [r, setR] = useState(known || null);
  const [missing, setMissing] = useState(false);
  const [people, setPeople] = useState([]);
  const [host, setHost] = useState(null);
  const [joined, setJoined] = useState(known?.joined_by_me || false);
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    let row = null;
    if (user) row = (await supabase.from('runs').select('*').eq('id', id).maybeSingle()).data;
    if (!row) row = (await supabase.from('open_runs').select('*').eq('id', id).maybeSingle()).data;
    if (!row) { setMissing(!known); return; }
    setR({ visibility: 'open', ...row, at: nextAt(row) ?? Date.parse(row.starts_at), hosting: !!user && row.host_id === user.id });
    const [p, h, j] = await Promise.all([
      supabase.rpc('run_people', { p_run: id }), supabase.rpc('run_host_name', { p_run: id }),
      user ? supabase.from('run_joins').select('run_id').eq('run_id', id).eq('user_id', user.id) : { data: [] },
    ]);
    setPeople(p.data || []); setHost(h.data || null); setJoined((j.data || []).length > 0);
  }, [id, user, known]);
  useEffect(() => { load(); }, [load]);

  if (missing) return <p className="muted">This run is private, cancelled or no longer on the calendar.</p>;
  if (!r) return <p className="muted">Loading…</p>;

  const act = async (fn, done) => {
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) return say(friendly(error.message));
    say(done); await load(); onChanged();
  };
  const join = (e) => {
    if (!user) return setSignIn(true);
    const from = e.currentTarget;
    return act(async () => { const res = await supabase.from('run_joins').insert({ run_id: id }); if (!res.error) celebrate(from); return res; }, 'You are in. It is on your calendar feed.');
  };
  const leave = () => act(() => supabase.from('run_joins').delete().eq('run_id', id).eq('user_id', user.id), 'You left this run.');
  const remove = async () => {
    if (!window.confirm(r.joined ? `Delete this run? ${r.joined} runner${r.joined === 1 ? '' : 's'} joined it.` : 'Delete this run?')) return;
    const { error } = await supabase.from('runs').delete().eq('id', id);
    if (error) return say(friendly(error.message));
    say('Run deleted.'); onChanged(); onClose();
  };
  const share = async () => {
    const url = shareUrl(id);
    try {
      if (navigator.share) await navigator.share({ title: r.title, text: `${r.title}, ${longWhen(r.at)}`, url });
      else { await navigator.clipboard.writeText(url); say('Link copied.'); }
    } catch {}
  };
  const download = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([runIcs(r, r.visibility === 'open' ? shareUrl(id) : null)], { type: 'text/calendar' }));
    a.download = 'run.ics'; a.click(); URL.revokeObjectURL(a.href);
  };
  const full = r.capacity != null && r.joined >= r.capacity;

  return (
    <div className="run-detail">
      <dl className="kv">
        <dt>When</dt><dd>{longWhen(r.at)} · {duration(r.duration_min)}{r.repeats_weekly && <> · every {weekday(r.at)}</>}</dd>
        {(r.meeting_point || r.city) && <><dt>Where</dt><dd>{[r.meeting_point, r.city].filter(Boolean).join(', ')}</dd></>}
        {r.distance_km != null && <><dt>Distance</dt><dd>{km(r.distance_km)}</dd></>}
        {paceRange(r) && <><dt>Pace</dt><dd>{paceRange(r)}</dd></>}
        {host && !r.hosting && <><dt>Host</dt><dd>{host}</dd></>}
        {r.visibility === 'open'
          ? <><dt>Going</dt><dd>{r.joined} joined{r.capacity != null && <> of {r.capacity}</>}{people.length > 0 && <small className="who">{people.map((p) => p.name + (p.is_host ? ' (host)' : '')).join(', ')}</small>}</dd></>
          : <><dt>Seen by</dt><dd>Only you</dd></>}
      </dl>
      {r.notes && <p className="note">{r.notes}</p>}
      <div className="actions">
        {!r.hosting && r.visibility === 'open' && (joined
          ? <button className="btn on" disabled={busy} onClick={leave}><Icon name="check" />Going · tap to leave</button>
          : <button className="btn primary" disabled={busy || full} onClick={join}>{full ? 'Full' : 'Join this run'}</button>)}
        <div className="actions-2">
          {r.map_url ? <a className="btn" href={r.map_url} target="_blank" rel="noopener noreferrer"><Icon name="pin" />Map</a>
            : <button className="btn" onClick={download}><Icon name="cal" />Add to calendar</button>}
          {r.visibility === 'open' && <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`${r.title}, ${longWhen(r.at)}\n${shareUrl(id)}`)}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" />WhatsApp</a>}
          {r.visibility === 'open' ? <button className="btn" onClick={share}><Icon name="share" />Share</button>
            : <button className="btn" onClick={() => onEdit(r)}><Icon name="edit" />Edit</button>}
        </div>
        {r.map_url && <button className="btn" onClick={download}><Icon name="cal" />Add to calendar</button>}
        {r.hosting && (
          <div className="actions-2">
            {r.visibility === 'open' ? <button className="btn" onClick={() => onEdit(r)}><Icon name="edit" />Edit</button> : <span />}
            <button className="btn danger" onClick={remove}>Delete run</button>
          </div>
        )}
      </div>
      <Sheet open={signIn} onClose={() => setSignIn(false)} title="Sign in to join">
        <EmailForm intro="Sign in and you are one tap from joining. The host sees your first name." />
      </Sheet>
    </div>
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
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, '');
  const https = `${base}/rest/v1/rpc/run_feed?token=${token}&apikey=${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`;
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

export default function Runs({ cities }) {
  const { user, ready, enabled } = useSession();
  const [tab, setTab] = useState('open');
  const [open, setOpen] = useState(null);
  const [mine, setMine] = useState([]);
  const [off, setOff] = useState(false);
  const [city, setCity] = useState('');
  const [when, setWhen] = useState('all');
  const [sel, setSel] = useState(null);
  const [form, setForm] = useState(null); // null, {} for new, or a run to edit
  const [signIn, setSignIn] = useState(false);
  const [wantNew, setWantNew] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const o = await supabase.from('open_runs').select('*').order('next_at').limit(200);
    if (o.error) { setOff(true); return; }
    let hosted = [], joined = [];
    if (user) {
      const [h, j] = await Promise.all([
        supabase.from('runs').select('*').eq('host_id', user.id),
        supabase.from('run_joins').select('run_id').eq('user_id', user.id),
      ]);
      hosted = h.data || [];
      const ids = (j.data || []).map((x) => x.run_id);
      if (ids.length) joined = (await supabase.from('runs').select('*').in('id', ids)).data || [];
    }
    const hostIds = new Set(hosted.map((r) => r.id)), joinIds = new Set(joined.map((r) => r.id));
    setOpen(o.data.map((r) => ({ ...r, visibility: 'open', at: Date.parse(r.next_at), hosting: hostIds.has(r.id), joined_by_me: joinIds.has(r.id) })));
    setMine([...hosted.map((r) => ({ ...r, hosting: true })), ...joined.map((r) => ({ ...r, joined_by_me: true }))]
      .filter((r) => !r.cancelled).map((r) => ({ ...r, at: nextAt(r) })).filter((r) => r.at !== null).sort((a, b) => a.at - b.at));
  }, [user]);

  useEffect(() => { if (ready) load(); }, [ready, load]);
  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get('run')) setSel(p.get('run'));
    if (p.get('tab') === 'mine') setTab('mine');
    if (p.get('new')) setWantNew(true);
  }, []);
  const show = (id) => {
    setSel(id);
    window.history.replaceState(null, '', id ? `?run=${id}` : window.location.pathname);
  };

  const openCities = useMemo(() => [...new Set((open || []).map((r) => r.city).filter(Boolean))].sort(), [open]);
  // Saturday or Sunday in India, whatever the visitor's own time zone.
  const weekend = (t) => [0, 6].includes(new Date(t + 198e5).getUTCDay());
  const openRows = useMemo(() => (open || []).filter((r) => (!city || r.city === city) && (when === 'all' || weekend(r.at) === (when === 'weekend'))), [open, city, when]);
  const known = sel ? [...mine, ...(open || [])].find((r) => r.id === sel) : null;
  const add = () => (user ? setForm({}) : setSignIn(true));

  // Arrived from "Host a run": open the form, or sign-in first.
  useEffect(() => {
    if (!wantNew || !ready || off) return;
    setWantNew(false);
    if (user) setForm({}); else setSignIn(true);
  }, [wantNew, ready, user, off]);

  if (!enabled || off) {
    return <div className="card card-pad"><p className="muted">Daily runs are being switched on. Check back soon.</p></div>;
  }

  return (
    <>
      <div className="cal runs">
        <div className="cal-filters">
          <div className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === 'open'} className={tab === 'open' ? 'on' : ''} onClick={() => setTab('open')}>Open runs</button>
            <button role="tab" aria-selected={tab === 'mine'} className={tab === 'mine' ? 'on' : ''} onClick={() => setTab('mine')}>My runs{mine.length > 0 && <span className="count">{mine.length}</span>}</button>
          </div>
          {tab === 'open' && (
            <div className="seg" role="group" aria-label="Days">
              {[['all', 'Any day'], ['weekday', 'Weekdays'], ['weekend', 'Weekend']].map(([k, label]) => (
                <button key={k} className={when === k ? 'on' : ''} aria-pressed={when === k} onClick={() => setWhen(k)}>{label}</button>
              ))}
            </div>
          )}
          {tab === 'open' && openCities.length > 1 && (
            <select className="select" value={city} onChange={(e) => setCity(e.target.value)} aria-label="City">
              <option value="">All cities</option>
              {openCities.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          )}
          <button className="btn primary push" onClick={add}><Icon name="plus" />New run</button>
        </div>
        <div className="list" role="tabpanel">
          {tab === 'open' && (open === null
            ? <div className="empty-state"><p>Loading runs…</p></div>
            : <RunList rows={openRows} onOpen={show} empty={<><p>No open runs {when === 'weekend' ? 'this weekend' : when === 'weekday' ? 'on weekdays' : 'yet'}{city ? ` in ${city}` : ''}.</p><button className="btn small" onClick={add}>Host the first one</button></>} />)}
          {tab === 'mine' && (!user
            ? <div className="pad signin-inline"><EmailForm intro="Sign in to plan runs and link them to your calendar." /></div>
            : <RunList rows={mine} onOpen={show} empty={<><p>Nothing planned.</p><button className="btn small" onClick={add}>Add a run</button></>} />)}
        </div>
      </div>
      {tab === 'mine' && user && <CalendarLink />}

      <Sheet open={!!sel} onClose={() => show(null)} title={known?.title || 'Run'}>
        {sel && <RunDetail key={sel} id={sel} known={known} onClose={() => show(null)} onChanged={load}
          onEdit={(r) => { show(null); setForm(r); }} />}
      </Sheet>
      <Sheet open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit run' : 'New run'}>
        {form && <RunForm run={form.id ? form : null} cities={cities} onDone={(saved) => { setForm(null); if (saved) { setTab('mine'); load(); } }} />}
      </Sheet>
      <Sheet open={signIn} onClose={() => setSignIn(false)} title="Sign in to add a run">
        <EmailForm intro="Runs are saved to your account. Private unless you open them." />
      </Sheet>
    </>
  );
}
