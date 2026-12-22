'use client';
import { useEffect, useRef, useState } from 'react';
import localFont from 'next/font/local';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { parts } from '@/lib/dates';
import { km } from '@/lib/distance';
import { RUN_TYPES } from '@/lib/plan';
import { decodePolyline } from '@/components/runs/RoadToRace';
import { FINISH_LOOKS, exactKm, finishCard, gpxPoints, parseTime } from '@/lib/finishcard';

const barlow = localFont({ src: '../../fonts/barlow-condensed-800-latin.woff2', weight: '800', style: 'normal' });
const serif = localFont({ src: [
  { path: '../../fonts/instrument-serif-400-latin.woff2', weight: '400', style: 'normal' },
  { path: '../../fonts/instrument-serif-400-italic-latin.woff2', weight: '400', style: 'italic' },
] });
const wide = localFont({ src: '../../fonts/unbounded-latin.woff2', weight: '500 800', style: 'normal' });
const NONE = [];

// races: [{ slug, name, city, date (last edition, or null), dists, results, timing }].
export default function Finish({ races }) {
  const { user } = useSession();
  const [slug, setSlug] = useState(races[0]?.slug || '');
  const race = races.find((r) => r.slug === slug) || races[0];
  const [dist, setDist] = useState('');
  const [day, setDay] = useState('');
  const [time, setTime] = useState('');
  const [bib, setBib] = useState('');
  const [run, setRun] = useState(null);
  const [gpx, setGpx] = useState(null);
  const [photo, setPhoto] = useState(null);
  const [look, setLook] = useState('minimal');
  const [clear, setClear] = useState(false);
  const [lines, setLines] = useState(true);
  const [size, setSize] = useState('story');
  const [note, setNote] = useState('');
  const shown = useRef(null);
  const canvas = useRef(null);

  // ?race=slug from a race page's Results.
  useEffect(() => {
    const s = new URLSearchParams(location.search).get('race');
    if (s && races.some((r) => r.slug === s)) setSlug(s);
  }, [races]);
  useEffect(() => { setDist(race?.dists.find((d) => km(d)) || race?.dists[0] || ''); setDay(race?.date || ''); setRun(null); }, [race]);

  // Their own run on race day, the one nearest the distance, for the route.
  useEffect(() => {
    setRun(null);
    if (!supabase || !user || !day) return;
    const from = Date.parse(`${day}T00:00:00+05:30`);
    supabase.from('runner_activities').select('sport_type, distance_m, summary_polyline')
      .gte('started_at', new Date(from).toISOString()).lt('started_at', new Date(from + 864e5).toISOString())
      .then(({ data }) => {
        const want = (exactKm(km(dist)) || 0) * 1000;
        const runs = (data || []).filter((a) => RUN_TYPES.includes(a.sport_type) && a.summary_polyline);
        runs.sort((a, b) => Math.abs(a.distance_m - want) - Math.abs(b.distance_m - want));
        setRun(runs[0] ? decodePolyline(runs[0].summary_polyline) : null);
      });
  }, [user, day, dist]);

  const secs = parseTime(time);
  const have = gpx || run;
  const pts = (lines && have) || NONE;

  useEffect(() => {
    if (!race || !secs) { canvas.current = null; if (shown.current) shown.current.replaceChildren(); return; }
    let gone = false;
    const sans = `${getComputedStyle(document.documentElement).getPropertyValue('--font-sans').trim() || 'system-ui'}, system-ui, sans-serif`;
    const f = { body: sans, cond: `${barlow.style.fontFamily}, ${sans}`, serif: `${serif.style.fontFamily}, Georgia, serif`, wide: `${wide.style.fontFamily}, ${sans}` };
    Promise.all([`800 100px ${f.cond}`, `400 100px ${f.serif}`, `italic 400 100px ${f.serif}`, `800 100px ${f.wide}`, `500 30px ${f.wide}`, `600 40px ${sans}`, `700 40px ${sans}`].map((q) => document.fonts.load(q))).catch(() => {}).then(() => {
      if (gone) return;
      const p = day ? parts(day) : null;
      const cv = finishCard({ race: race.name, city: race.city, dist, km: km(dist), date: p ? `${p.day} ${p.mon} ${p.year}` : '', time: secs, bib: bib.trim(), pts, photo }, look, size, clear, f);
      canvas.current = cv;
      cv.className = 'finish-canvas';
      cv.setAttribute('role', 'img');
      cv.setAttribute('aria-label', `${race.name}, ${dist}, ${time}`);
      shown.current?.replaceChildren(cv);
    });
    return () => { gone = true; };
  }, [race, dist, day, secs, bib, pts, photo, look, size, clear, time]);

  const pick = (file, then) => { if (file) then(file); };
  const onPhoto = (file) => { const img = new Image(); img.onload = () => setPhoto(img); img.src = URL.createObjectURL(file); };
  const onGpx = async (file) => { const p = gpxPoints(await file.text()); setGpx(p.length > 1 ? p : null); setNote(p.length > 1 ? '' : 'No route in that file.'); };

  const save = () => canvas.current?.toBlob(async (blob) => {
    const file = new File([blob], `${race.slug}-${look}${clear ? '-clear' : ''}.png`, { type: 'image/png' });
    try { if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; } } catch (e) { if (e?.name === 'AbortError') return; }
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
  }, 'image/png');

  if (!race) return <p className="muted">No race has finished yet this season.</p>;
  return (
    <div className="finish">
      <form className="card card-pad form" onSubmit={(e) => e.preventDefault()}>
        <div className="form-grid">
          <label className="field"><span>Race</span>
            <select value={slug} onChange={(e) => setSlug(e.target.value)}>
              {races.map((r) => <option key={r.slug} value={r.slug}>{r.name}</option>)}
            </select>
          </label>
          <label className="field"><span>Race day</span>
            <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
          <label className="field"><span>Distance</span>
            <select value={dist} onChange={(e) => setDist(e.target.value)}>{race.dists.map((d) => <option key={d}>{d}</option>)}</select>
          </label>
          <label className="field"><span>Official time <small>as the results show it</small></span>
            <input inputMode="numeric" placeholder="1:52:08" value={time} onChange={(e) => setTime(e.target.value)} aria-invalid={time && !secs ? 'true' : undefined} />
          </label>
          <label className="field"><span>Bib <small>optional</small></span>
            <input maxLength={8} value={bib} onChange={(e) => setBib(e.target.value.replace(/[^0-9A-Za-z-]/g, ''))} />
          </label>
        </div>
        {race.results && <p className="small"><a href={race.results} target="_blank" rel="noopener">Find your time in the official results{race.timing ? ` by ${race.timing}` : ''} ↗</a></p>}
        <div className="btn-row">
          <label className="btn">{photo ? 'Change photo' : 'Add a photo'}<input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files[0], onPhoto)} /></label>
          {photo && <button type="button" className="btn ghost" onClick={() => setPhoto(null)}>No photo</button>}
          <label className="btn">{gpx ? 'Change route' : 'Route from a GPX'}<input type="file" accept=".gpx,application/gpx+xml" hidden onChange={(e) => pick(e.target.files[0], onGpx)} /></label>
        </div>
        <p className="muted small">
          {gpx ? 'Route from your GPX file.' : run ? 'Route from your run on race day.' : user ? 'No run with a map that day. Add a GPX, or leave the route off.' : 'Sign in to use your run’s route, or add a GPX.'}
          {note && ` ${note}`} Your photo stays on this device.
        </p>
      </form>

      <div className="finish-opts">
        <div className="chips" role="radiogroup" aria-label="Look">
          {FINISH_LOOKS.map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={look === k} className={look === k ? 'on' : ''} onClick={() => setLook(k)}>{label}</button>)}
        </div>
        <div className="chips" role="radiogroup" aria-label="Size">
          {[['story', 'Story'], ['post', 'Post']].map(([k, label]) => <button key={k} type="button" role="radio" aria-checked={size === k} className={size === k ? 'on' : ''} onClick={() => setSize(k)}>{label}</button>)}
        </div>
      </div>
      {have && <label className="check small"><input type="checkbox" checked={lines} onChange={(e) => setLines(e.target.checked)} /><span>Show the route</span></label>}
      <label className="check small"><input type="checkbox" checked={clear} onChange={(e) => setClear(e.target.checked)} /><span>See-through, to lay over a photo in Instagram or any editor</span></label>

      <div className={`finish-preview${clear ? ' see-through' : ''}`} ref={shown} />
      {!secs && <p className="muted finish-empty">{time ? 'Type the time like 1:52:08 or 52:08.' : 'Type your official time to see your card.'}</p>}
      {secs && <div className="btn-row"><button type="button" className="btn primary" onClick={save}>Save or share</button></div>}
    </div>
  );
}
