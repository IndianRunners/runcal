'use client';
import { useEffect, useMemo, useState } from 'react';
import { useSession } from '@/components/account/Session';
import Scan from '@/components/connect/Scan';
import { qr } from '@/lib/qr';
import { vcard, cleanPhone, cleanInsta, cleanStrava, racesNow, tagRecords } from '@/lib/contact';
import { qrCard } from '@/lib/qrcard';
import { shareCard } from '@/lib/share';
import { todayIST, medDate } from '@/lib/dates';

const KEY = 'runcal:contact';
const WAYS = [['strava', 'Strava', cleanStrava], ['insta', 'Instagram', cleanInsta], ['phone', 'Number', cleanPhone]];
const day = (iso) => medDate(iso).split(' ').slice(1).join(' ');

// Your code to show, or the camera to read theirs.
export default function Connect({ races }) {
  const [tab, setTab] = useState('mine');
  return (
    <>
      <div className="seg connect-tabs" role="radiogroup" aria-label="Show or scan">
        {[['mine', 'My code'], ['scan', 'Scan']].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={tab === v} className={tab === v ? 'on' : ''} onClick={() => setTab(v)}>{l}</button>)}
      </div>
      {tab === 'mine' ? <Mine races={races} /> : <Scan />}
    </>
  );
}

// Their own contact as a code another phone's camera can keep. Saved on this device only, and never sent.
function Mine({ races }) {
  const { user, profile, city, say } = useSession();
  const [me, setMe] = useState(null); // { name, strava, insta, phone, on: { strava, insta, phone } }
  const [edit, setEdit] = useState(false);
  const [met, setMet] = useState('');
  const [today, setToday] = useState('');
  const [nfc, setNfc] = useState(null); // null: this browser cannot write tags. Else '' or the write in progress
  const [drop, setDrop] = useState(false); // this phone can hand over a contact file: AirDrop

  useEffect(() => {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch {}
    setMe(saved || { name: '', strava: '', insta: '', phone: '', on: { strava: true, insta: true, phone: false } });
    setEdit(!saved);
    setToday(todayIST());
    try { setDrop(Boolean(navigator.canShare?.({ files: [new File(['x'], 'me.vcf', { type: 'text/vcard' })] }))); } catch {}
    if ('NDEFReader' in window) setNfc('');
    navigator.serviceWorker?.register('/connect/sw.js', { scope: '/connect/' }).catch(() => {});
  }, []);
  useEffect(() => { if (today) setMet((m) => m || racesNow(races, today, city)); }, [races, today, city]);
  // Signed in and nothing typed yet: what RunCal already knows of them.
  useEffect(() => {
    if (!edit || !user) return;
    setMe((m) => m && { ...m, name: m.name || profile?.display_name || '', insta: m.insta || profile?.instagram || '', strava: m.strava || (user.app_metadata?.strava_athlete_id ? `strava.com/athletes/${user.app_metadata.strava_athlete_id}` : '') });
  }, [user, profile, edit]);

  const good = useMemo(() => me && Object.fromEntries(WAYS.map(([k, , clean]) => [k, clean(me[k])])), [me]);
  const race = races.find((r) => r.name === met.trim());
  const some = useMemo(() => {
    const s = me && Object.fromEntries(WAYS.map(([k]) => [k, me.on[k] ? good[k] : null]));
    return s && !edit && me.name.trim() && WAYS.some(([k]) => s[k]) ? { name: me.name, ...s } : null;
  }, [me, good, edit]);
  const card = useMemo(() => {
    if (!some) return null;
    const where = met.trim().slice(0, 60);
    return vcard({ ...some, met: where ? `${where}, ${day(race?.date || today)}` : `a run, ${day(today)}` });
  }, [some, met, race, today]);
  const code = useMemo(() => card && qr(card), [card]);
  if (!me) return null;

  const keep = (next) => { setMe(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch {} };
  const set = (k) => (e) => setMe({ ...me, [k]: e.target.value });
  const bad = WAYS.filter(([k]) => me[k].trim() && !good[k]).map(([k]) => k);
  const ready = me.name.trim() && !bad.length && WAYS.some(([k]) => good[k]);
  const save = (e) => {
    e.preventDefault();
    if (!ready) return;
    // A way with nothing behind it is not switched on; one of the others is, if none was.
    const on = { ...me.on };
    if (!WAYS.some(([k]) => on[k] && good[k])) on[WAYS.find(([k]) => good[k])[0]] = true;
    keep({ ...me, on }); setEdit(false);
  };

  if (edit) return (
    <form className="card card-pad connect-form" onSubmit={save}>
      <label className="field"><span>Name</span><input required maxLength={40} autoComplete="name" value={me.name} onChange={set('name')} /></label>
      <label className="field"><span>Strava profile link</span><input value={me.strava} onChange={set('strava')} autoCapitalize="none" aria-invalid={bad.includes('strava')} />
        {bad.includes('strava') && <small role="alert">Paste the link from Share on your Strava profile.</small>}</label>
      <label className="field"><span>Instagram</span><input value={me.insta} onChange={set('insta')} autoCapitalize="none" placeholder="@name" aria-invalid={bad.includes('insta')} />
        {bad.includes('insta') && <small role="alert">Up to 30 letters, digits, dots or underscores.</small>}</label>
      <label className="field"><span>Number</span><input type="tel" autoComplete="tel" value={me.phone} onChange={set('phone')} aria-invalid={bad.includes('phone')} />
        <small role={bad.includes('phone') ? 'alert' : undefined}>{bad.includes('phone') ? 'A 10-digit Indian number, or one that starts with + and its country code.' : 'Only in your code when you switch it on.'}</small></label>
      <button className="btn primary" type="submit" disabled={!ready}>Make my code</button>
      <p className="muted small">Fill in at least one. It stays on this phone: RunCal never receives it.</p>
    </form>
  );

  const send = async () => { try { await navigator.share({ files: [new File([card], `${me.name.trim()}.vcf`, { type: 'text/vcard' })] }); } catch (e) { if (e?.name !== 'AbortError') say('Could not send. Show the code instead.'); } };
  // Chrome on Android only. It waits for a tag for half a minute, then lets go of the reader.
  const tag = async () => {
    const stop = new AbortController(), late = setTimeout(() => stop.abort(), 30000);
    setNfc('Hold a tag to the back of your phone.');
    try { await new window.NDEFReader().write({ records: tagRecords(some) }, { signal: stop.signal }); say('Written. Anyone can tap it now.'); }
    catch (e) { say(e?.name === 'NotAllowedError' ? 'Allow NFC for this site, then try again.' : e?.name === 'AbortError' ? 'No tag found.' : e?.name === 'NotSupportedError' ? 'This phone has no NFC.' : 'Could not write. NFC may be off, or the tag is locked or too small.'); }
    clearTimeout(late); setNfc('');
  };
  const picture = async () => { if (await shareCard(await qrCard(code, me.name.trim()), 'runcal-connect', '') === 'saved') say('Picture saved.'); };
  return (
    <section className="card card-pad connect" aria-label="Your code">
      <h2>{me.name}</h2>
      <div className="chips" role="group" aria-label="What to share">
        {WAYS.filter(([k]) => good[k]).map(([k, label]) => <button key={k} type="button" aria-pressed={me.on[k]} className={me.on[k] ? 'on' : ''} onClick={() => keep({ ...me, on: { ...me.on, [k]: !me.on[k] } })}>{label}</button>)}
      </div>
      {code ? <Code rows={code} label={`Contact code for ${me.name}`} /> : <p className="connect-none muted">Pick at least one to share.</p>}
      <label className="field"><span>Where you met</span><input list="connect-races" maxLength={60} value={met} onChange={(e) => setMet(e.target.value)} placeholder="A race or a run" /></label>
      <datalist id="connect-races">{races.map((r) => <option key={r.name} value={r.name} />)}</datalist>
      <p className="muted small">Goes into the note of the contact, so they remember who you are.</p>
      <div className="btn-row">
        {drop && <button className="btn primary" type="button" disabled={!card} onClick={send}>Send by AirDrop</button>}
        <button className="btn" type="button" disabled={!card} onClick={picture}>Lock screen picture</button>
        {nfc !== null && <button className="btn" type="button" disabled={!some || nfc !== ''} onClick={tag}>Write an NFC tag</button>}
        <button className="btn ghost" type="button" onClick={() => setEdit(true)}>Edit</button>
      </div>
      <p className="small" role="status">{nfc}</p>
      {nfc !== null && <p className="muted small">A tag is a sticker or wristband others tap with their phone. Use an NTAG215 or bigger; writing replaces what is on it, and anyone who taps it can read it.</p>}
      <p className="muted small">Race day: put the picture on your lock screen and there is nothing to open. This page works without signal too, if you open it once in the week before.</p>
    </section>
  );
}

// Dark on white in either theme, with the clear edge a camera needs.
function Code({ rows, label }) {
  const n = rows.length + 8;
  const d = rows.map((r, y) => r.map((on, x) => (on ? `M${x + 4} ${y + 4}h1v1h-1z` : '')).join('')).join('');
  return <svg className="connect-code" viewBox={`0 0 ${n} ${n}`} role="img" aria-label={label} shapeRendering="crispEdges"><rect width={n} height={n} fill="#fff" /><path d={d} fill="#000" /></svg>;
}
