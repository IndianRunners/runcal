'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import localFont from 'next/font/local';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { medDate, parts, istDay } from '@/lib/dates';
import { km } from '@/lib/distance';
import { RUN_TYPES } from '@/lib/plan';
import { decodePolyline } from '@/lib/polyline';
import { finishCard, gpxPoints, looksFor, trim } from '@/lib/finishcard';
import { exactKm, parseTime, showTime } from '@/lib/time';
import { medalThumb } from '@/lib/medal';
import { receiptCard } from '@/lib/receipt';
import { shareCard } from '@/lib/share';
import { distIn, fetchResult, readResult, resultLink, runResult } from '@/lib/result';
import { sameRace } from '@/lib/watch';
import Medal from './Medal';

const barlow = localFont({ src: '../../fonts/barlow-condensed-800-latin.woff2', weight: '800', style: 'normal' });
const serif = localFont({ src: [
  { path: '../../fonts/instrument-serif-400-latin.woff2', weight: '400', style: 'normal' },
  { path: '../../fonts/instrument-serif-400-italic-latin.woff2', weight: '400', style: 'italic' },
] });
const wide = localFont({ src: '../../fonts/unbounded-latin.woff2', weight: '500 800', style: 'normal' });
const NONE = [];
const PAGES = ['receipt', 'debrief']; // printed on their own paper: no photo, colour or see-through
// A canvas can sit in one place only: the receipt is on show and in the list at once.
const copyOf = (cv) => { const c = document.createElement('canvas'); c.width = cv.width / 3; c.height = cv.height / 3; c.getContext('2d').drawImage(cv, 0, 0, c.width, c.height); return c; };
// Run by the runner on the results page they have open: hands its words to this page, after the #, which no server sees.
const TAP = "javascript:void(location.href='https://runcal.link/finish/#page='+encodeURIComponent((String(getSelection())||document.body.innerText).slice(0,20000)))";
const OTHER = { slug: '', city: '', date: null, dists: ['42.2K', '21.1K', '10K', '5K'], results: null, timing: null };
const firstDist = (r) => r?.dists.find((d) => km(d)) || r?.dists[0] || '';

// races: [{ slug, name, city, date (last edition, or null), dists, results, timing }].
export default function Finish({ races }) {
  const { user, profile } = useSession();
  const [slug, setSlug] = useState(races[0]?.slug || '');
  const [other, setOther] = useState({ name: '', city: '' }); // a race RunCal does not list
  const race = useMemo(() => races.find((r) => r.slug === slug) || { ...OTHER, ...other }, [races, slug, other]);
  const [dist, setDist] = useState(firstDist(races[0]));
  const [day, setDay] = useState(races[0]?.date || '');
  const [name, setName] = useState('');
  const [paste, setPaste] = useState('');
  const [found, setFound] = useState(null); // what a results page said beyond the fields: { splits, gun, ranks, by, synced, at, elev }
  const [said, setSaid] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [time, setTime] = useState('');
  const [bib, setBib] = useState('');
  const [run, setRun] = useState(null);
  const [mine, setMine] = useState([]); // their latest synced runs, each with the race it was when known
  const [one, setOne] = useState('');
  const touched = useRef(false); // they started on something themselves: leave it alone
  const [gpx, setGpx] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [look, setLook] = useState('minimal');
  const picked = useRef(false); // they chose a look: another run keeps it
  const [thumbs, setThumbs] = useState([]); // [look, name, its small preview]
  const [ink, setInk] = useState('#ffffff');
  const [say, setSay] = useState('');
  const [goal, setGoal] = useState('');
  const [clear, setClear] = useState(false);
  const [lines, setLines] = useState(true);
  const [size, setSize] = useState('story');
  const [note, setNote] = useState('');
  const [medal, setMedal] = useState(null); // what to engrave: { c, f }
  const [lead, setLead] = useState(false); // they came for the medal: it stands above the form
  const shown = useRef(null);
  const canvas = useRef(null);

  const choose = (s) => { const r = races.find((q) => q.slug === s) || OTHER; setSlug(r.slug); setDist(firstDist(r)); setDay(r.date || ''); setFound(null); };
  // ?race=slug from a race page's Results.
  useEffect(() => {
    const s = new URLSearchParams(location.search).get('race');
    if (s && races.some((r) => r.slug === s)) choose(s);
    if (location.hash === '#medal') { picked.current = true; setLook('medal'); setLead(true); }
    if (!location.hash.startsWith('#page=')) return;
    touched.current = true;
    try {
      const r = readResult(decodeURIComponent(location.hash.slice(6)));
      if (r.net) fill(r);
      setSaid(r.net ? 'Filled in. Check it against your result.' : 'No finish time on that page. Open your own result first, then tap the bookmark.');
    } catch { /* a cut-off link */ }
    history.replaceState(null, '', location.pathname);
  }, [races]); // eslint-disable-line

  // Signed in: their latest race, else their latest run, is a receipt before they touch anything.
  // ?run=id asks for one run, ?race=slug for their run at that race only.
  useEffect(() => {
    setMine([]); setOne('');
    if (!supabase || !user) return undefined;
    let gone = false;
    const COLS = 'source, source_id, strava_activity_id, sport_type, name, started_at, distance_m, moving_time_s, elevation_m, splits, tags_set';
    const runs = () => supabase.from('runner_activities').select(COLS).in('sport_type', RUN_TYPES).gt('moving_time_s', 0);
    const q = new URLSearchParams(location.search), want = /^\d+$/.exec(q.get('run') || '')?.[0];
    Promise.all([runs().order('started_at', { ascending: false }).limit(50), supabase.rpc('strava_race_matches'), want ? runs().eq('strava_activity_id', want) : { data: [] }]).then(([a, m, w]) => {
      if (gone) return;
      const list = [...(w.data || []), ...(a.data || []).filter((r) => String(r.strava_activity_id) !== want)].map((r) => ({
        ...r, id: `${r.source}-${r.source_id}`,
        race: (r.strava_activity_id && (m.data || []).find((x) => String(x.strava_activity_id) === String(r.strava_activity_id))?.name)
          || (r.tags_set?.includes('Competition') && races.find((x) => sameRace(r.name || '', x.name))?.name) || '',
      }));
      setMine(list);
      const slugWant = q.get('race'), at = slugWant && races.find((r) => r.slug === slugWant);
      const first = want ? w.data?.length && list[0] : at ? list.find((r) => r.race === at.name) : list.find((r) => r.race) || list[0];
      if (first && !touched.current) { setOne(first.id); fill(runResult(first, first.race)); }
    });
    return () => { gone = true; };
  }, [user?.id, races]); // eslint-disable-line
  useEffect(() => { if (profile?.display_name) setName((n) => n || profile.display_name); }, [profile]);

  // Their own run on race day, the one nearest the distance, for the route.
  useEffect(() => {
    setRun(null);
    if (!supabase || !user || !day) return undefined;
    let gone = false;
    const from = Date.parse(`${day}T00:00:00+05:30`);
    supabase.from('runner_activities').select('sport_type, distance_m, summary_polyline')
      .gte('started_at', new Date(from).toISOString()).lt('started_at', new Date(from + 864e5).toISOString())
      .then(({ data }) => {
        if (gone) return;
        const want = (exactKm(km(dist)) || 0) * 1000;
        const runs = (data || []).filter((a) => RUN_TYPES.includes(a.sport_type) && a.summary_polyline);
        runs.sort((a, b) => Math.abs(a.distance_m - want) - Math.abs(b.distance_m - want));
        setRun(runs[0] ? decodePolyline(runs[0].summary_polyline) : null);
      });
    return () => { gone = true; };
  }, [user, day, dist]);

  // A results link, a Strava link of their own, or the copied page. Only what it says is filled in.
  const fill = (r) => {
    const known = r.event && !r.plain && races.find((q) => sameRace(r.event, q.name));
    // A race it does not name is asked for, unless they came from that race's page.
    if (known) choose(known.slug); else if (r.event || !new URLSearchParams(location.search).get('race')) { choose(''); setOther({ name: r.event || '', city: r.city || '' }); }
    // What it does not say is left empty, not carried over from another race.
    setDay(r.date || ''); setDist(r.dist || ''); setTime(r.net ? showTime(r.net) : ''); setBib(r.bib || '');
    if (r.name) setName(r.name);
    setFound({ splits: r.splits, gun: r.gun, ranks: r.ranks, by: r.by, synced: r.synced, at: r.at, elev: r.elev, kms: r.kms, hr: r.hr });
    if (!picked.current) setLook('receipt');
  };
  const wants = resultLink(paste)?.bib === false; // a whole race's link: which runner?
  const read = async () => {
    const link = resultLink(paste);
    setOne('');
    if (link && wants) link.bib = bib.trim();
    setSaid(''); setBusy(true);
    try {
      if (!link) {
        const r = readResult(paste);
        if (!r.net) setSaid('No finish time in that. Copy the whole page of your own result and paste it here.');
        else { fill(r); setSaid('Filled in. Check it against your result.'); }
      } else if (link.from === 'strava') {
        const { data } = user ? await supabase.from('runner_activities').select('source, name, started_at, distance_m, moving_time_s, elevation_m, splits').eq('strava_activity_id', link.id).maybeSingle() : {};
        if (data?.moving_time_s) { fill(runResult(data, mine.find((r) => String(r.strava_activity_id) === String(link.id))?.race)); setSaid('Filled in from your run.'); }
        else setSaid(user ? 'That is not one of your synced runs.' : 'Sign in to use your own Strava run.');
      } else if (link.from === 'other') {
        if (link.event) fill({ event: link.event.replace(/\s*\b20\d\d\b/, ''), dist: distIn(link.event), net: null, splits: [] });
        setTime(''); setBib('');
        setSaid('That site keeps its results to its own page. Open your result there and use the one-tap button below, or copy the page and paste it here.');
      } else {
        const r = await fetchResult(link);
        if (r) { fill(r); setSaid(`Filled in from ${r.by}.`); } else setSaid(wants ? 'No finish time for that bib.' : 'No finish time at that link.');
      }
    } catch { setSaid('Could not reach the results site. Copy the page of your result and paste it here.'); }
    setBusy(false);
  };

  const secs = parseTime(time);
  // A goal half or twice the time run is a slip: 1:50 for 1:50:00.
  const aim = parseTime(goal), aims = aim && secs && aim > secs / 2 && aim < secs * 2 ? aim : null;
  const have = gpx || run;
  const pts = (lines && have) || NONE;

  // What every picture of this run shows, and the fonts to draw it in.
  const drawing = () => {
    const sans = `${getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'system-ui'}, system-ui, sans-serif`;
    const f = { body: sans, cond: `${barlow.style.fontFamily}, ${sans}`, serif: `${serif.style.fontFamily}, Georgia, serif`, wide: `${wide.style.fontFamily}, ${sans}` };
    const p = day ? parts(day) : null;
    const c = { ...found, say, goal: aims, day: day ? new Date(`${day}T12:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' }) : '', race: race.name, city: race.city, dist, km: km(dist), date: p ? `${p.day} ${p.mon} ${p.year}` : '', time: secs, bib: bib.trim(), pts, photo };
    return Promise.all([`800 100px ${f.cond}`, `400 100px ${f.serif}`, `italic 400 100px ${f.serif}`, `800 100px ${f.wide}`, `500 30px ${f.wide}`, `600 40px ${sans}`, `700 40px ${sans}`].map((q) => document.fonts.load(q))).catch(() => {}).then(() => ({ c, f }));
  };
  const slipOf = (c) => receiptCard({ ...c, name: name.trim(), url: `https://runcal.link/${race.slug ? `race/${race.slug}/` : ''}` });

  useEffect(() => {
    if (!race.name || (!secs && look !== 'medal')) { canvas.current = null; if (shown.current) shown.current.replaceChildren(); return; }
    let gone = false;
    drawing().then(({ c, f }) => {
      if (gone) return;
      const looks = looksFor(c), draw = looks.some(([k]) => k === look) ? look : 'minimal'; // their look needs what this run lacks
      if (draw !== look) { setLook(draw); return; }
      if (look === 'medal') { canvas.current = null; shown.current?.replaceChildren(); setMedal({ c: { ...c, name: name.trim() }, f }); return; }
      const cv = look === 'receipt' ? slipOf(c) : finishCard({ ...c, ink }, look, size, clear, f);
      canvas.current = cv;
      cv.className = `finish-canvas${look === 'receipt' ? ' is-receipt' : ''}`;
      cv.setAttribute('role', 'img');
      cv.setAttribute('aria-label', `${race.name}, ${dist}, ${time}`);
      shown.current?.replaceChildren(cv);
    });
    return () => { gone = true; };
  }, [race, dist, day, secs, bib, pts, photo, look, size, clear, time, name, found, ink, say, aims]);

  // The small previews, apart: they stay as they are while a look, size, colour or name is tried.
  useEffect(() => {
    if (!race.name || !secs) { setThumbs([]); return undefined; }
    let gone = false;
    drawing().then(({ c, f }) => {
      if (!gone) setThumbs(looksFor(c).map(([k, label]) => [k, label, k === 'medal' ? medalThumb(c, f) : k === 'receipt' ? slipOf(c) : trim(finishCard({ ...c, ink: '#ffffff', bare: true }, k, 'post', true, f, 0.4))]));
    });
    return () => { gone = true; };
  }, [race, dist, day, secs, bib, pts, photo, found, say, aims]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (file, then) => { if (file) then(file); };
  const onPhoto = (file) => { const img = new Image(); const url = URL.createObjectURL(file); const end = (ok) => { URL.revokeObjectURL(url); if (ok) setPhoto(img); setNote(ok ? '' : 'This browser cannot open that photo. Try a JPG or PNG.'); }; img.onload = () => end(true); img.onerror = () => end(false); img.src = url; };
  const onGpx = async (file) => { const p = gpxPoints(await file.text()); setGpx(p.length > 1 ? p : null); setNote(p.length > 1 ? '' : 'No route in that file.'); };

  const save = () => canvas.current?.toBlob((blob) => shareCard(blob, `${race.slug || 'race'}-${look}${clear && !PAGES.includes(look) ? '-clear' : ''}`), 'image/png');

  return (
    <div className={`finish${lead ? ' medal-first' : ''}`}>
      <form className="card card-pad form" onSubmit={(e) => e.preventDefault()} onChange={() => { touched.current = true; }}>
        {mine.length > 0 && <label className="field"><span>Your run</span>
          <select value={one} onChange={(e) => { const r = mine.find((x) => x.id === e.target.value); if (r) { setOne(r.id); setSaid(''); fill(runResult(r, r.race)); } }}>
            {!one && <option value="">Choose</option>}
            {mine.map((r) => <option key={r.id} value={r.id}>{r.race || r.name || 'Run'} · {medDate(istDay(r.started_at))} · {(r.distance_m / 1000).toFixed(1)} km</option>)}
          </select>
        </label>}
        <details className="finish-own" open={!one}>
        <summary>{mine.length ? 'Official result or changes' : 'Your race'}</summary>
        <label className="field"><span>Your result <small>paste its link, or the page itself</small></span>
          <textarea rows={2} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder="https://" />
        </label>
        {wants && <label className="field"><span>Your bib</span><input maxLength={8} value={bib} onChange={(e) => setBib(e.target.value.replace(/[^0-9A-Za-z-]/g, ''))} /></label>}
        <div className="btn-row"><button type="button" className="btn" disabled={!paste.trim() || busy || (wants && !bib)} onClick={read}>{busy ? 'Reading' : 'Fill it in'}</button></div>
        <p className="muted small" role="status">{said}</p>
        <details>
          <summary>One tap from any results site</summary>
          <div className="btn-row"><a className="btn" ref={(a) => a?.setAttribute('href', TAP)} onClick={(e) => e.preventDefault()}>RunCal receipt</a><button type="button" className="btn ghost" onClick={() => navigator.clipboard.writeText(TAP).then(() => setCopied(true), () => {})}>{copied ? 'Copied' : 'Copy it'}</button></div>
          <p className="muted small">Computer: drag the first button to your bookmarks bar. Phone: copy it, bookmark any page, then edit that bookmark and paste this as its address. Open your own result, tap the bookmark, and the receipt is made here. In Chrome on a phone, type the bookmark’s name in the address bar to tap it.</p>
        </details>
        <div className="form-grid">
          <label className="field"><span>Race</span>
            <select value={slug} onChange={(e) => choose(e.target.value)}>
              {races.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
              <option value="">Another race</option>
            </select>
          </label>
          {!slug && <label className="field"><span>Name of the race</span><input maxLength={80} value={other.name} onChange={(e) => setOther({ ...other, name: e.target.value })} /></label>}
          <label className="field"><span>Race day</span>
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <label className="field"><span>Distance</span>
            <select value={dist} onChange={(e) => { setDist(e.target.value); setFound(null); }}>{!dist && <option value="">Choose</option>}{[...new Set([...race.dists, dist])].filter(Boolean).map((d) => <option key={d}>{d}</option>)}</select>
          </label>
          <label className="field"><span>Official time <small>as the results show it</small></span>
            <input inputMode="numeric" placeholder="1:52:08" value={time} onChange={(e) => { setTime(e.target.value); setFound(null); }} aria-invalid={time && !secs ? 'true' : undefined} />
          </label>
          <label className="field"><span>Bib <small>optional</small></span>
            <input maxLength={8} value={bib} onChange={(e) => setBib(e.target.value.replace(/[^0-9A-Za-z-]/g, ''))} />
          </label>
          {['receipt', 'medal'].includes(look) && <label className="field"><span>Your name <small>optional</small></span><input maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>}
        </div>
        {race.results && <p className="small"><a href={race.results} target="_blank" rel="noopener">Find your time in the official results{race.timing ? ` by ${race.timing}` : ''} ↗</a></p>}
        <div className="btn-row">
          <label className="btn">{gpx ? 'Change route' : 'Route from a GPX'}<input type="file" accept=".gpx,application/gpx+xml" hidden onChange={(e) => pick(e.target.files[0], onGpx)} /></label>
        </div>
        <p className="muted small">
          {gpx ? 'Route from your GPX file.' : run ? 'Route from your run on race day.' : user ? 'No run with a map that day. Add a GPX, or leave the route off.' : 'Sign in with Strava and your runs fill this in, or add a GPX.'}
          {note && ` ${note}`} Your photo stays on this device.
        </p>
        </details>
      </form>

      {thumbs.length > 0 && <div className="looks" role="radiogroup" aria-label="Look">
        {thumbs.map(([k, label, cv]) => <button key={k} type="button" role="radio" aria-checked={look === k} aria-label={label} title={label} className={`look look-${k}${look === k ? ' on' : ''}`} onClick={() => { picked.current = true; setLook(k); }} ref={(b) => { if (b && b.firstChild !== cv) b.replaceChildren(k === 'receipt' && cv === canvas.current ? copyOf(cv) : cv); }} />)}
      </div>}
      {look === 'message' && <label className="field"><span>Your words <small>optional</small></span><input maxLength={90} value={say} onChange={(e) => setSay(e.target.value)} /></label>}
      {look === 'debrief' && <label className="field"><span>Your goal <small>optional</small></span><input inputMode="numeric" placeholder="1:50:00" value={goal} onChange={(e) => setGoal(e.target.value)} aria-invalid={goal && !aims ? 'true' : undefined} /></label>}
      <div className="finish-opts">
        {!PAGES.includes(look) && secs && <div className="btn-row">
          <label className="btn">{photo ? 'Change photo' : 'Add a photo'}<input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files[0], onPhoto)} /></label>
          {photo && <button type="button" className="btn ghost" onClick={() => setPhoto(null)}>No photo</button>}
        </div>}
        {![...PAGES, 'bib', 'medal'].includes(look) && secs && <label className="check small"><input type="color" value={ink} onChange={(e) => setInk(e.target.value)} /><span>Colour</span></label>}
        {look !== 'receipt' && <div className="chips" role="radiogroup" aria-label="Size">
          {[['story', 'Story'], ['post', 'Post']].map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={size === k} className={size === k ? 'on' : ''} onClick={() => setSize(k)}>{label}</button>)}
        </div>}
      </div>
      {have && <label className="check small"><input type="checkbox" checked={lines} onChange={(e) => setLines(e.target.checked)} /><span>Show the route</span></label>}
      {!PAGES.includes(look) && <label className="check small"><input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} /><span>See-through, to lay over a photo in Instagram or any editor</span></label>}

      {look === 'medal' && medal && race.name && <Medal {...medal} size={size} clear={clear} file={race.slug || 'race'} />}
      <div className={`finish-preview${clear && !PAGES.includes(look) ? ' see-through' : ''}`} ref={shown} />
      {!secs && <p className="muted finish-empty">{time ? 'Type the time like 1:52:08 or 52:08.' : look === 'medal' ? 'Add your official time and it is engraved on the back.' : 'Type your official time to see your card or receipt.'}</p>}
      {secs && !race.name && <p className="muted finish-empty">Add the name of the race to see it.</p>}
      {secs && race.name && look !== 'medal' && <div className="btn-row">{look === 'receipt' && <button type="button" className="btn primary" onClick={() => window.print()}>Print</button>}<button type="button" className={look === 'receipt' ? 'btn' : 'btn primary'} onClick={save}>Save or share</button></div>}
    </div>
  );
}
