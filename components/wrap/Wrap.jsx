'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { fromExport, fromZip, wrapOf, cards, yearsIn, KINDS, wrapText, crewFile, readCrew, fkm, nf } from '@/lib/wrap';
import { Anton, Barlow_Condensed } from 'next/font/google';
import { wrapCard } from '@/lib/wrapcard';
import { wrapCardPRC } from '@/lib/wrapcard-prc';
import { shareCard } from '@/lib/card';

const YEAR = 2026;
const anton = Anton({ weight: '400', subsets: ['latin'] });
const barlow = Barlow_Condensed({ weight: ['500', '700', '800'], subsets: ['latin'] });
const LOOKS = [['runcal', 'RunCal'], ['prc', 'PuneRunners'], ['riso', 'Riso'], ['bold', 'Bold'], ['receipt', 'Receipt']];
const STEPS = [
  ['Sign in on strava.com', 'In a browser, not the app. On a phone, use the browser too.'],
  ['Settings → My Account', 'Tap your profile picture, then Settings, then My Account.'],
  ['Download or Delete Your Account → Get Started', 'Nothing is deleted. Downloading is its own step.'],
  ['Request your archive', 'Under the download part. Leave the delete part alone.'],
  ['Open Strava’s email', 'Usually within a few hours. Download the ZIP it links to.'],
  ['Drop the ZIP here', 'As it came, however big. Only the activity list inside is read.'],
];

export default function Wrap() {
  const { user, profile } = useSession();
  const [acts, setActs] = useState(null);
  const [source, setSource] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [conn, setConn] = useState(undefined);
  const [name, setName] = useState('');
  const [year, setYear] = useState(YEAR);
  const [kind, setKind] = useState('all');
  const [size, setSize] = useState('story');
  const [look, setLook] = useState('runcal');
  const [imgs, setImgs] = useState([]);
  const [at, setAt] = useState(0);
  const [crew, setCrew] = useState([]);
  const [metric, setMetric] = useState('km');
  const reel = useRef(null);

  useEffect(() => { setName((profile?.display_name || '').trim().split(/\s+/)[0] || ''); }, [profile]);
  useEffect(() => {
    if (!supabase || !user) { setConn(null); return; }
    supabase.from('strava_connections').select('revoked, history_complete').maybeSingle().then(({ data }) => setConn(data && !data.revoked ? data : null));
  }, [user]);

  const fromRunCal = async () => {
    setBusy('Reading your activities…'); setErr('');
    const all = [];
    // Two years, for the year-on-year card. Paged: PostgREST returns 1,000 rows at a time.
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('strava_activities').select('sport_type, name, started_at, distance_m, moving_time_s, elevation_m')
        .gte('started_at', `${YEAR - 1}-01-01T00:00:00+05:30`).order('started_at').range(from, from + 999);
      if (error) { setBusy(''); setErr('Could not read your activities. Try again.'); return; }
      all.push(...data.map((a) => ({ ...a, distance_m: Number(a.distance_m || 0), moving_time_s: Number(a.moving_time_s || 0), elevation_m: Number(a.elevation_m || 0), gear: '' })));
      if (data.length < 1000) break;
    }
    setBusy('');
    if (!all.length) { setErr('No activities on RunCal yet. Drop your Strava export instead.'); return; }
    setActs(all); setSource('runcal'); setYear(yearsIn(all).includes(YEAR) ? YEAR : yearsIn(all)[0]);
  };
  const fromFile = async (file) => {
    if (!file) return;
    setBusy('Reading your export…'); setErr('');
    try {
      const text = /\.zip$/i.test(file.name) || file.type.includes('zip') ? await fromZip(file) : await file.text();
      const all = fromExport(text);
      setActs(all); setSource('export'); setYear(yearsIn(all).includes(YEAR) ? YEAR : yearsIn(all)[0]);
    } catch (e) { setErr(e.message || 'Could not read that file.'); }
    setBusy('');
  };

  const Y = acts ? wrapOf(acts, year, kind) : null;
  const deck = Y ? cards(Y, name.trim()).map((c, i, a) => ({ ...c, pos: (i + 1) / a.length, total: a.length })) : [];
  const key = `${year}|${kind}|${name}|${size}|${look}|${acts?.length}`;
  useEffect(() => {
    if (!Y) { setImgs([]); return; }
    let gone = false; const urls = [];
    (async () => {
      const out = [];
      for (let i = 0; i < deck.length; i++) {
        const blob = look === 'prc' ? await wrapCardPRC(deck[i], Y, i, size, anton.style.fontFamily) : await wrapCard(deck[i], Y, i, size, look, barlow.style.fontFamily);
        if (gone) return;
        const url = URL.createObjectURL(blob); urls.push(url); out.push({ url, blob, id: deck[i].id });
        setImgs([...out]);
      }
    })();
    return () => { gone = true; urls.forEach((u) => URL.revokeObjectURL(u)); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (i) => { const el = reel.current?.children[i]; if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }); };
  const onScroll = () => { const r = reel.current; if (r?.children[0]) setAt(Math.round(r.scrollLeft / r.children[0].offsetWidth)); };
  const save = (img) => { const a = document.createElement('a'); a.href = img.url; a.download = `runcal-wrap-${year}-${img.id}.png`; a.click(); };
  const saveAll = async () => { for (const img of imgs) { save(img); await new Promise((r) => setTimeout(r, 350)); } };
  const say = (t) => { setBusy(t); setTimeout(() => setBusy(''), 2200); };

  const kinds = acts ? [['all', 'Everything'], ...KINDS.filter(([k]) => wrapOf(acts, year, k)).map(([k, l]) => [k, l])] : [];
  const addCrew = async (files) => {
    const got = [];
    for (const f of files) { try { const c = readCrew(JSON.parse(await f.text())); if (c) got.push(c); } catch {} }
    if (!got.length) { setErr('Those are not RunCal crew files.'); return; }
    setCrew((cur) => [...cur.filter((c) => !got.some((g) => g.name === c.name && g.year === c.year)), ...got]);
  };
  const exportCrew = () => {
    const blob = new Blob([JSON.stringify(crewFile(Y, name.trim()))], { type: 'application/json' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `runcal-crew-${(name || 'me').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${year}.json`; a.click();
  };
  const ranked = [...crew].sort((a, b) => b[metric] - a[metric]);
  const top = ranked[0]?.[metric] || 1;
  const show = { km: (c) => `${fkm(c.km)} km`, sec: (c) => `${nf(c.sec / 3600)} h`, n: (c) => nf(c.n), up: (c) => `${nf(c.up)} m` };

  return (
    <>
      <header className="wrap-hero">
        <p className="wrap-eyebrow">Strava Wrap · {YEAR}</p>
        <h1>Your {YEAR} in motion.</h1>
        <p className="muted">Every run, ride, walk and swim as a story of cards to share. Made in your browser; nothing is uploaded.</p>
        <div className="wrap-src">
          {conn ? (
            <button className="btn primary" type="button" onClick={fromRunCal} disabled={!!busy}>Make mine from Strava on RunCal</button>
          ) : conn === null && !user ? (
            <Link className="btn primary" href="/account/">Sign in with Strava</Link>
          ) : conn === null ? (
            <Link className="btn primary" href="/account/">Connect Strava</Link>
          ) : null}
          <label className="wrap-drop">
            <b>Or drop your Strava export</b>
            <span>The ZIP Strava emails you, or activities.csv from inside it.</span>
            <input type="file" accept=".zip,.csv,application/zip,text/csv" onChange={(e) => fromFile(e.target.files?.[0])} />
          </label>
        </div>
        {conn && !conn.history_complete && <p className="muted small">RunCal is still bringing in your older activities, so totals may be short for now. The export is always complete.</p>}
        {busy && <p className="muted" aria-live="polite">{busy}</p>}
        {err && <p className="wrap-err" role="alert">{err}</p>}
      </header>

      {Y && (
        <section className="card card-pad wrap-recap" aria-label="Your wrap">
          <div className="wrap-ctrls">
            <label className="field"><span>Name on the cards</span><input maxLength={30} value={name} onChange={(e) => setName(e.target.value)} /></label>
            <label className="field"><span>Year</span><select value={year} onChange={(e) => { setYear(Number(e.target.value)); setKind('all'); }}>{yearsIn(acts).map((y) => <option key={y}>{y}</option>)}</select></label>
          </div>
          <div className="wrap-pick">
            <div className="seg" role="radiogroup" aria-label="Sport">
              {kinds.map(([k, l]) => <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? 'on' : ''} onClick={() => setKind(k)}>{l}</button>)}
            </div>
            <div className="seg" role="radiogroup" aria-label="Design">
              {LOOKS.map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={look === v} className={look === v ? 'on' : ''} onClick={() => setLook(v)}>{l}</button>)}
            </div>
            <div className="seg" role="radiogroup" aria-label="Size">
              {[['story', 'Story'], ['square', 'Insta · WhatsApp']].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={size === v} className={size === v ? 'on' : ''} onClick={() => setSize(v)}>{l}</button>)}
            </div>
          </div>
          <p className="muted small">{source === 'export' ? 'From your Strava export.' : 'From your activities on RunCal.'} {nf(Y.n)} activities in {year}.</p>
          <div className="wrap-dots" aria-hidden="true">{deck.map((c, i) => <i key={c.id} className={i <= at ? 'on' : ''} />)}</div>
          <div className="wrap-stage">
            <button className="wrap-nav l" type="button" aria-label="Previous card" onClick={() => go(Math.max(0, at - 1))}>‹</button>
            <div className={`wrap-reel wrap-${size}`} ref={reel} onScroll={onScroll} tabIndex={0} aria-label="Wrap cards">
              {deck.map((c, i) => <figure key={c.id}>{imgs[i] ? <img src={imgs[i].url} alt={`${c.kicker}. ${c.title || c.big || ''}`} /> : <span />}</figure>)}
            </div>
            <button className="wrap-nav r" type="button" aria-label="Next card" onClick={() => go(Math.min(deck.length - 1, at + 1))}>›</button>
          </div>
          <div className="btn-row">
            <button className="btn primary" type="button" disabled={!imgs[at]} onClick={async () => { const how = await shareCard(imgs[at].blob, `runcal-wrap-${year}-${imgs[at].id}`, wrapText(Y, name.trim())); if (how === 'saved') say('Saved to your downloads.'); }}>Share this card</button>
            <button className="btn" type="button" disabled={!imgs[at]} onClick={() => save(imgs[at])}>Save this card</button>
            <button className="btn" type="button" disabled={imgs.length < deck.length} onClick={saveAll}>Save all {deck.length}</button>
            <button className="btn" type="button" onClick={async () => { try { await navigator.clipboard.writeText(wrapText(Y, name.trim())); say('Copied.'); } catch { say('Could not copy.'); } }}>Copy text</button>
          </div>
        </section>
      )}

      {!Y && (
        <section className="card card-pad wrap-how">
          <h2>Getting your Strava export</h2>
          <p className="muted">Strava shows anyone’s activities only to them, so your own export is the private way in. RunCal is not part of Strava.</p>
          <ol>{STEPS.map(([b, p]) => <li key={b}><b>{b}</b><span>{p}</span></li>)}</ol>
        </section>
      )}

      <section className="card card-pad wrap-crew">
        <h2>Crew board</h2>
        <p className="muted">Each friend makes their wrap here and saves a crew file: totals only, no routes or times. Drop everyone’s files to rank the crew.</p>
        <div className="btn-row">
          {Y && <button className="btn" type="button" onClick={exportCrew}>Save my crew file</button>}
          {Y && <button className="btn" type="button" onClick={() => setCrew((c) => [...c.filter((x) => x.name !== (name.trim() || 'Runner')), readCrew(crewFile(Y, name.trim()))])}>Add me</button>}
          <label className="btn">Drop crew files<input type="file" accept=".json,application/json" multiple hidden onChange={(e) => addCrew([...(e.target.files || [])])} /></label>
        </div>
        {ranked.length > 0 && <>
          <div className="seg" role="radiogroup" aria-label="Rank by" style={{ marginTop: 12 }}>
            {[['km', 'Distance'], ['sec', 'Time'], ['n', 'Activities'], ['up', 'Climbing']].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={metric === v} className={metric === v ? 'on' : ''} onClick={() => setMetric(v)}>{l}</button>)}
          </div>
          {new Set(ranked.map((c) => `${c.year}|${c.kind}`)).size > 1 && <p className="muted small">Files from different years or sports: compare with care.</p>}
          <ol className="wrap-board">
            {ranked.map((c) => <li key={`${c.name}|${c.year}`}><b>{c.name}</b><span className="wrap-bar"><i style={{ width: `${(c[metric] / top) * 100}%` }} /></span><span>{show[metric](c)}</span></li>)}
          </ol>
        </>}
      </section>
    </>
  );
}
