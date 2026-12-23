'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { fromExport, fromZip, spansIn, wrapOf, cards, yearsIn, wrapText, crewFile, readCrew, fkm, nf, zipOf } from '@/lib/wrap';
import localFont from 'next/font/local';
import { wrapCard, wrapVideo } from '@/lib/wrapcard';
import { shareCard } from '@/lib/share';

const YEAR = 2026;
const anton = localFont({ src: '../../fonts/anton-400-latin.woff2', weight: '400', style: 'normal' });
const barlow = localFont({ src: [
  { path: '../../fonts/barlow-condensed-500-latin.woff2', weight: '500', style: 'normal' },
  { path: '../../fonts/barlow-condensed-700-latin.woff2', weight: '700', style: 'normal' },
  { path: '../../fonts/barlow-condensed-800-latin.woff2', weight: '800', style: 'normal' },
] });
const shoulders = localFont({ src: '../../fonts/big-shoulders-latin.woff2', weight: '100 900', style: 'normal', adjustFontFallback: false });
const mono = localFont({ src: '../../fonts/jetbrains-mono-latin.woff2', weight: '100 800', style: 'normal' });
const FONTS = { anton: anton.style.fontFamily, condensed: barlow.style.fontFamily, shoulders: shoulders.style.fontFamily, mono: mono.style.fontFamily };
const KEEP = 'runcal:wrap-export';
const LOOKS = [['runcal', 'RunCal', '#000', '#ff6b3d'], ['prc', 'PuneRunners', '#7A1F2B', '#F28C28'], ['riso', 'Riso', '#f2ebdd', '#0a6fb8'], ['bold', 'Bold', '#c6ff3d', '#000'], ['receipt', 'Receipt', '#f4f1ea', '#111']];
const STEPS = [
  ['Sign in on strava.com', 'In a browser, not the app. On a phone, use the browser too.'],
  ['Settings → My Account', 'Tap your profile picture, then Settings, then My Account.'],
  ['Download or Delete Your Account → Get Started', 'Nothing is deleted. Downloading is its own step.'],
  ['Request your archive', 'Under the download part. Leave the delete part alone.'],
  ['Open Strava’s email', 'Usually within a few hours. Download the ZIP it links to.'],
  ['Drop the ZIP here', 'As it came, however big. Only the activity list inside is read.'],
];

export default function Wrap() {
  const { user, profile, ready: known } = useSession();
  const [acts, setActs] = useState(null);
  const [source, setSource] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState('');
  const [conn, setConn] = useState(undefined);
  const [own, setOwn] = useState(false); // signed in, with activities on RunCal of its own
  const [name, setName] = useState('');
  const [typed, setTyped] = useState('');
  const [year, setYear] = useState(YEAR);
  const [unit, setUnit] = useState('year');
  const [pick, setPick] = useState(0); // the month or week shown, by its first day; 0 is the newest
  const [size, setSize] = useState('story');
  const [look, setLook] = useState('runcal');
  const [imgs, setImgs] = useState([]);
  const [at, setAt] = useState(0);
  const [crew, setCrew] = useState([]);
  const [metric, setMetric] = useState('km');
  const reel = useRef(null), recap = useRef(null);
  const [from, setFrom] = useState(0);
  const [cap, setCap] = useState(99);
  const [clip, setClip] = useState(null);
  const [recAt, setRecAt] = useState(0); // the card being recorded, from 1; 0 when idle
  const [song, setSong] = useState(null);
  const [playing, setPlaying] = useState(false);
  // A new wrap: bring the cards into view, once the sign-in button above has settled and nothing will move them.
  const settled = conn !== undefined;
  useEffect(() => { if (source && settled) recap.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, [source, settled]);

  useEffect(() => { const n = (profile?.display_name || '').trim().split(/\s+/)[0] || ''; setName(n); setTyped(n); }, [profile]);
  // The cards are redrawn once typing pauses, not on every key.
  useEffect(() => { const t = setTimeout(() => setName(typed), 350); return () => clearTimeout(t); }, [typed]);
  // Nothing is offered until the saved sign-in has been read: a runner who is signed in is never asked to sign in.
  useEffect(() => {
    if (!supabase) { setConn(null); return; }
    if (!user) { if (known) setConn(null); return; }
    supabase.from('strava_connections').select('revoked, history_complete').maybeSingle().then(({ data, error }) => {
      if (error) { setErr('Could not read your account. Reload to try again.'); return; }
      const live = data && !data.revoked ? data : null;
      setConn(live);
      // No Strava does not mean no activities: a COROS account has its own, and
      // the wrap reads both from the same place.
      if (live) return;
      supabase.from('runner_activities').select('started_at', { count: 'exact', head: true })
        .then(({ count }) => setOwn((count || 0) > 0), () => {});
    });
  }, [user, known]);

  // Only the latest load may land, and each one redraws the cards, even with the same number of activities.
  const turn = useRef(0);
  const [loaded, setLoaded] = useState(0);
  const take = (all, src) => { setLoaded((n) => n + 1); setActs(all); setSource(src); setYear(yearsIn(all).includes(YEAR) ? YEAR : yearsIn(all)[0]); };
  const fromRunCal = async () => {
    const me = ++turn.current;
    setBusy('Reading your activities…'); setErr('');
    const all = [];
    // Two years, for the year-on-year card. Paged: PostgREST returns 1,000 rows at a time.
    for (let from = 0; ; from += 1000) {
      const { data, error } = await supabase.from('runner_activities').select('sport_type, name, started_at, distance_m, moving_time_s, elevation_m')
        .gte('started_at', `${YEAR - 1}-01-01T00:00:00+05:30`).order('started_at').range(from, from + 999);
      if (me !== turn.current) return;
      if (error) { setBusy(''); setErr('Could not read your activities. Try again.'); return; }
      all.push(...data.map((a) => ({ ...a, distance_m: Number(a.distance_m || 0), moving_time_s: Number(a.moving_time_s || 0), elevation_m: Number(a.elevation_m || 0), gear: '' })));
      if (data.length < 1000) break;
    }
    setBusy('');
    if (!all.length) { setErr('No activities on RunCal yet. Drop your Strava export instead.'); return; }
    take(all, 'runcal');
  };
  const fromFile = async (file) => {
    if (!file) return;
    turn.current += 1;
    setBusy('Reading your export…'); setErr('');
    try {
      const text = /\.zip$/i.test(file.name) || file.type.includes('zip') ? await fromZip(file) : await file.text();
      const all = fromExport(text);
      take(all, 'export');
      // Kept in this browser, and only here, so the file is dropped once. Too big to keep: it is just not kept.
      try { localStorage.setItem(KEEP, JSON.stringify(all)); } catch {}
    } catch (e) { setErr(e.message || 'Could not read that file.'); }
    setBusy('');
  };
  const forget = () => { try { localStorage.removeItem(KEEP); } catch {} setActs(null); setSource(''); };
  // A returning runner gets their wrap without asking: the export kept here, or else their Strava on RunCal.
  useEffect(() => {
    try { const all = JSON.parse(localStorage.getItem(KEEP) || 'null'); if (Array.isArray(all) && all.length && all.every((a) => typeof a?.started_at === 'string' && typeof a?.sport_type === 'string')) take(all, 'export'); } catch {}
  }, []);
  useEffect(() => { if ((conn || own) && !acts && !busy) fromRunCal(); }, [conn, own]); // eslint-disable-line react-hooks/exhaustive-deps

  // The account page links straight to a month or a week.
  useEffect(() => { const h = window.location.hash.slice(1); if (h === 'month' || h === 'week') setUnit(h); }, []);
  const spans = useMemo(() => (acts && unit !== 'year' ? spansIn(acts, unit) : []), [acts, unit]);
  const span = spans.find((s) => s.from === pick) || spans[0] || null;
  const Y = acts ? wrapOf(acts, span?.year ?? year, 'all', span) : null; // every sport, always
  const tag = span ? span.label.toLowerCase().replace(/[^a-z0-9]+/g, '-') : year;
  const choose = (u, p) => { setUnit(u); setPick(p); setPlaying(false); setAt(0); if (reel.current) reel.current.scrollLeft = 0; };
  const deck = Y ? cards(Y, name.trim()).map((c, i, a) => ({ ...c, pos: (i + 1) / a.length, total: a.length })) : [];
  const key = `${tag}|${name}|${size}|${look}|${loaded}`;
  useEffect(() => {
    if (!Y) { setImgs([]); return; }
    setFrom(0);
    let gone = false;
    (async () => {
      // The card on screen first; each new picture replaces the old one in place, so nothing blanks.
      for (const i of [...new Set([Math.min(at, deck.length - 1), ...deck.keys()])]) {
        const blob = await wrapCard(deck[i], Y, i, size, look, FONTS);
        if (gone) return;
        const url = URL.createObjectURL(blob);
        setImgs((cur) => { const n = cur.slice(0, deck.length); if (n[i]) setTimeout(URL.revokeObjectURL, 1000, n[i].url); n[i] = { url, blob, id: deck[i].id, key }; return n; });
      }
    })();
    return () => { gone = true; };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const go = (i) => { const el = reel.current?.children[i]; if (el) el.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }); };
  const onScroll = () => { const r = reel.current; if (r?.children[0]) setAt(Math.round(r.scrollLeft / r.children[0].offsetWidth)); };
  const fresh = (m) => (m?.key === key ? m : null), cur = fresh(imgs[at]), ready = deck.length > 0 && deck.every((_, i) => fresh(imgs[i]));
  const say = (t) => { setBusy(t); setTimeout(() => setBusy(''), 2600); };
  const down = (href, file) => { const a = document.createElement('a'); a.href = href; a.download = file; a.click(); };
  const save = (img) => down(img.url, `runcal-wrap-${tag}-${img.id}.png`);
  // The device's own share sheet does the saving: Save Images for Photos, Save to Files for Files.
  const canShare = (files) => { try { return !!navigator.canShare?.({ files }); } catch { return false; } };
  const sheet = typeof navigator !== 'undefined' && !!navigator.canShare;
  const pngs = () => imgs.map((m, i) => new File([m.blob], `runcal-wrap-${tag}-${String(i + 1).padStart(2, '0')}-${m.id}.png`, { type: 'image/png' }));
  const saveZip = async () => {
    const url = URL.createObjectURL(zipOf(await Promise.all(pngs().map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })))));
    down(url, `runcal-wrap-${tag}.zip`); setTimeout(URL.revokeObjectURL, 4000, url); say('Saved as one ZIP.');
  };
  // Some phones share ten files at a time; then the button walks through the cards in batches.
  const shareAll = async () => {
    const rest = pngs().slice(from);
    let batch = rest.slice(0, cap);
    if (!canShare(batch) && batch.length > 10) { batch = rest.slice(0, 10); setCap(10); }
    if (!canShare(batch)) return saveZip();
    try { await navigator.share({ files: batch }); } catch (e) {
      if (e?.name === 'AbortError') return;
      if (batch.length <= 10) return saveZip();
      setCap(10); say('This phone shares 10 at a time. Tap again.'); return;
    }
    setFrom(from + batch.length >= imgs.length ? 0 : from + batch.length);
  };
  // The cards as one quick video. Recording outlasts the tap that began it, so the share sheet waits for a second tap.
  const canFilm = typeof window !== 'undefined' && !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream;
  const film = clip?.key === `${key}|${song?.name || ''}` ? clip : null;
  const makeVideo = async () => {
    if (film) return shareFile(film.file);
    // Made in the tap itself: a browser lets sound start only from one.
    const ctx = song ? new (window.AudioContext || window.webkitAudioContext)() : null;
    setRecAt(1); setBusy('Keep this page open while it records.');
    try {
      const blob = await wrapVideo(imgs.map((m) => m.blob), size, (i) => setRecAt(i + 1), song && { ctx, file: song });
      const file = new File([blob], `runcal-wrap-${tag}.${blob.type.includes('mp4') ? 'mp4' : 'webm'}`, { type: blob.type });
      setClip({ file, key: `${key}|${song?.name || ''}` });
      if (canShare([file])) say('Video ready. Tap Share video.'); else await shareFile(file);
    } catch (e) { say(e.message || 'Could not make the video.'); }
    ctx?.close(); setRecAt(0);
  };
  // Play: the story moves on by itself, card after card, and stops at the last.
  useEffect(() => {
    if (!playing) return;
    if (at >= deck.length - 1) { setPlaying(false); return; }
    const t = setTimeout(() => go(at + 1), 2200);
    return () => clearTimeout(t);
  }, [playing, at, deck.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const play = () => {
    if (!playing && at >= deck.length - 1) { reel.current.scrollLeft = 0; setAt(0); }
    setPlaying(!playing);
  };
  const shareOne = async () => { const how = await shareCard(cur.blob, `runcal-wrap-${tag}-${cur.id}`, wrapText(Y, name.trim())); if (how === 'saved') say('Saved to your downloads.'); };
  const allLabel = !ready ? 'Drawing…' : from > 0 ? `Share the other ${deck.length - from}` : cap < deck.length ? `Share 1–${cap}` : `Share all ${deck.length}`;
  const shareFile = async (file) => {
    try { if (canShare([file])) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
    const url = URL.createObjectURL(file); down(url, file.name); setTimeout(URL.revokeObjectURL, 4000, url); say('Saved to your downloads.');
  };

  const addCrew = async (files) => {
    const got = [];
    for (const f of files) { try { const c = readCrew(JSON.parse(await f.text())); if (c) got.push(c); } catch {} }
    if (!got.length) { setErr('Those are not RunCal crew files.'); return; }
    setCrew((cur) => [...cur.filter((c) => !got.some((g) => g.name === c.name && g.year === c.year && g.span === c.span)), ...got]);
  };
  // Plain text, so every phone's share sheet will take it; the reader goes by what is inside.
  const exportCrew = () => shareFile(new File([JSON.stringify(crewFile(Y, name.trim()))], `runcal-crew-${(name || 'me').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${tag}.txt`, { type: 'text/plain' }));
  const ranked = [...crew].sort((a, b) => b[metric] - a[metric]);
  const top = ranked[0]?.[metric] || 1;
  const show = { km: (c) => `${fkm(c.km)} km`, sec: (c) => `${nf(c.sec / 3600)} h`, n: (c) => nf(c.n), up: (c) => `${nf(c.up)} m` };
  // The board as one more card, in the design and size picked above.
  const shareBoard = async () => {
    const by = { km: 'distance', sec: 'time', n: 'activities', up: 'climbing' }[metric];
    const card = { id: 'crew', kicker: 'Crew board', title: `Ranked by ${by}`, rows: ranked.map((c, i) => [`${i + 1}. ${c.name}`, show[metric](c), '']), pos: 1, total: 1 };
    const how = await shareCard(await wrapCard(card, Y, 0, size, look, FONTS), 'runcal-crew-board', '');
    if (how === 'saved') say('Saved to your downloads.');
  };

  return (
    <>
      <header className="wrap-hero">
        <p className="wrap-eyebrow">Strava Wrap · {YEAR}</p>
        <h1>Your {YEAR} in motion.</h1>
        <p className="muted">Every run, ride, walk and swim as a story of cards to share: the year, any month or any week. Made in your browser; nothing is uploaded.</p>
        <div className="wrap-src">
          {conn || own ? (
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
        {busy && !Y && <p className="muted" aria-live="polite">{busy}</p>}
        {err && <p className="wrap-err" role="alert">{err}</p>}
      </header>

      {Y && (
        <section className="card card-pad wrap-recap" aria-label="Your wrap" ref={recap}>
          <div className="seg wrap-unit" role="radiogroup" aria-label="Period">
            {[['year', 'Year'], ['month', 'Month'], ['week', 'Week']].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={unit === v} className={unit === v ? 'on' : ''} onClick={() => choose(v, 0)}>{l}</button>)}
          </div>
          <div className="wrap-top">
            <button className="wrap-play" type="button" aria-label={playing ? 'Pause the story' : 'Play the story'} aria-pressed={playing} onClick={play}>{playing ? '❚❚' : '▶'}</button>
            <div className="wrap-dots" aria-hidden="true">{deck.map((c, i) => <i key={c.id} className={i <= at ? 'on' : ''} />)}</div>
          </div>
          <div className={`wrap-stage wrap-stage-${size}`}>
            <button className="wrap-nav l" type="button" aria-label="Previous card" onClick={() => go(Math.max(0, at - 1))}>‹</button>
            {/* Tap the right half for the next card and the left for the one before, like a story. */}
            <div className={`wrap-reel wrap-${size}`} ref={reel} onScroll={onScroll} tabIndex={0} aria-label="Wrap cards"
              onClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); go(e.clientX > r.left + r.width / 2 ? Math.min(deck.length - 1, at + 1) : Math.max(0, at - 1)); }}>
              {deck.map((c, i) => <figure key={c.id}>{imgs[i] ? <img src={imgs[i].url} className={fresh(imgs[i]) ? '' : 'stale'} alt={`${c.kicker}. ${c.title || c.big || ''}`} /> : <span />}</figure>)}
            </div>
            <button className="wrap-nav r" type="button" aria-label="Next card" onClick={() => go(Math.min(deck.length - 1, at + 1))}>›</button>
          </div>
          <div className="wrap-looks" role="radiogroup" aria-label="Design">
            {LOOKS.map(([v, l, a, b]) => (
              <button key={v} type="button" role="radio" aria-checked={look === v} className={look === v ? 'on' : ''} onClick={() => setLook(v)}>
                <i style={{ background: `radial-gradient(circle at 70% 28%, ${b} 0 17%, transparent 18%), linear-gradient(${b}, ${b}) 22% 74% / 44% 9% no-repeat, ${a}` }} />{l}
              </button>
            ))}
          </div>
          <div className="btn-row wrap-acts">
            <button className="btn primary" type="button" disabled={!cur} onClick={shareOne}>Share this card</button>
            {sheet && <button className="btn" type="button" disabled={!ready} onClick={shareAll}>{allLabel}</button>}
            <button className="btn" type="button" disabled={!ready} onClick={saveZip}>Download ZIP</button>
            {canFilm && <button className="btn" type="button" disabled={!ready || recAt > 0} onClick={makeVideo}>{recAt ? `Recording ${recAt}/${deck.length}…` : film ? (canShare([film.file]) ? 'Share video' : 'Save video') : 'Make a video'}</button>}
          </div>
          {/* On a phone the two share actions sit in a bar just above the tabs. */}
          <div className="mobile-bar wrap-share">
            <button className="btn primary" type="button" disabled={!cur} onClick={shareOne}>Share this card</button>
            {sheet ? <button className="btn" type="button" disabled={!ready} onClick={shareAll}>{allLabel}</button> : <button className="btn" type="button" disabled={!ready} onClick={saveZip}>Download ZIP</button>}
          </div>
          {sheet && <p className="muted small wrap-hint">Share opens your device’s own sheet: Save Image for Photos, Save to Files for Files.</p>}
          <p className="recap-copy"><button className="linkish" type="button" disabled={!cur} onClick={() => save(cur)}>Save this card</button> · <button className="linkish" type="button" onClick={async () => { try { await navigator.clipboard.writeText(wrapText(Y, name.trim())); say('Copied.'); } catch { say('Could not copy.'); } }}>Copy text</button></p>
          {canFilm && <p className="recap-copy">{song
            ? <>Song in the video: {song.name} · <button className="linkish" type="button" onClick={() => setSong(null)}>Remove</button></>
            : <label className="linkish">Add a song to the video<input type="file" accept="audio/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) setSong(f); e.target.value = ''; }} /></label>}</p>}
          {busy && <p className="muted small wrap-hint" aria-live="polite">{busy}</p>}
          <div className="wrap-ctrls">
            <label className="field"><span>Name on the cards</span><input maxLength={30} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>
            {span
              ? <label className="field"><span>{unit === 'month' ? 'Month' : 'Week'}</span><select value={span.from} onChange={(e) => choose(unit, Number(e.target.value))}>{spans.map((s) => <option key={s.from} value={s.from}>{s.label}</option>)}</select></label>
              : <label className="field"><span>Year</span><select value={year} onChange={(e) => setYear(Number(e.target.value))}>{yearsIn(acts).map((y) => <option key={y}>{y}</option>)}</select></label>}
          </div>
          <div className="wrap-pick">
            <span>Size</span>
            <div className="seg" role="radiogroup" aria-label="Size">
              {[['story', 'Story'], ['square', 'Insta · WhatsApp']].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={size === v} className={size === v ? 'on' : ''} onClick={() => setSize(v)}>{l}</button>)}
            </div>
          </div>
          <p className="muted small">{source === 'export' ? 'From your Strava export, kept in this browser only.' : 'From your activities on RunCal.'} {nf(Y.n)} {Y.n === 1 ? 'activity' : 'activities'} in {span ? span.label : year}.{source === 'export' && <> <button className="linkish" type="button" onClick={forget}>Remove it</button></>}</p>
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
        <p className="muted">Each friend makes their wrap here and shares a crew file: totals only, no routes or times. Drop everyone’s files to rank the crew.</p>
        <div className="btn-row">
          {Y && <button className="btn" type="button" onClick={exportCrew}>Share my crew file</button>}
          {Y && <button className="btn" type="button" onClick={() => setCrew((c) => [...c.filter((x) => x.name !== (name.trim() || 'Runner')), readCrew(crewFile(Y, name.trim()))])}>Add me</button>}
          <label className="btn">Drop crew files<input type="file" accept=".json,.txt,application/json,text/plain" multiple hidden onChange={(e) => addCrew([...(e.target.files || [])])} /></label>
          {ranked.length > 0 && <button className="btn" type="button" onClick={shareBoard}>Share the board</button>}
        </div>
        {ranked.length > 0 && <>
          <div className="seg" role="radiogroup" aria-label="Rank by" style={{ marginTop: 12 }}>
            {[['km', 'Distance'], ['sec', 'Time'], ['n', 'Activities'], ['up', 'Climbing']].map(([v, l]) => <button key={v} type="button" role="radio" aria-checked={metric === v} className={metric === v ? 'on' : ''} onClick={() => setMetric(v)}>{l}</button>)}
          </div>
          {new Set(ranked.map((c) => `${c.year}|${c.kind}|${c.span}`)).size > 1 && <p className="muted small">Files from different dates or sports: compare with care.</p>}
          <ol className="wrap-board">
            {ranked.map((c) => <li key={`${c.name}|${c.year}|${c.span}`}><b>{c.name}</b><span className="wrap-bar"><i style={{ width: `${(c[metric] / top) * 100}%` }} /></span><span>{show[metric](c)}</span></li>)}
          </ol>
        </>}
      </section>
    </>
  );
}
