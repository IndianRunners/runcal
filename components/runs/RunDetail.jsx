'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { nextAt, km, weekday, longWhen, duration, runIcs, runUrl, mapLink, friendly } from '@/lib/runs';
import { celebrate } from '@/lib/fx';
import { useSession } from '@/components/account/Session';
import { SignInForm, Sheet } from '@/components/account/SignIn';
import People from '@/components/ui/People';
import Icon from '@/components/ui/Icon';
import Invite from '@/components/runs/Invite';

export default function RunDetail({ id, known, raceNames = {}, onClose, onEdit, onChanged = () => {} }) {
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
