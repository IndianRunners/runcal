'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { SignInForm } from '@/components/account/SignIn';
import { decodePolyline } from '@/components/runs/RoadToRace';
import Icon from '@/components/ui/Icon';
import Dog from '@/components/routes/Dog';
import { RUN_TYPES } from '@/lib/plan';
import { startOfIST, medDate, istDay } from '@/lib/dates';
import { shareCard } from '@/lib/card';
import { film } from '@/lib/wrapcard';
import { whereAt, regulars, wallOf, paintWall, WALL } from '@/lib/routes';
import { pace } from '@/lib/runs';
import { groundOf, numberOf } from '@/lib/ground';
import Num from '@/components/ui/Num';
import STOPS from '@/data/journey.json';

const END = STOPS[STOPS.length - 1];
const fmt = (n) => Math.round(n).toLocaleString('en-IN');
const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// The number on its way to a new value, so the dot travels instead of jumping.
function useGlide(value) {
  const [shown, setShown] = useState(0);
  const last = useRef(0);
  useEffect(() => {
    const from = last.current;
    let raf;
    const put = (v) => { last.current = v; setShown(v); };
    if (still()) { put(value); return undefined; }
    const t0 = performance.now();
    const tick = (t) => {
      const k = Math.min(1, Math.max(0, t - t0) / 1600), e = k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2;
      put(from + (value - from) * e);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value]);
  return shown;
}

// North at the top, longitude shrunk by latitude. A line and its cities, never a map with borders.
const Y = (lat) => 16 + (STOPS[0].lat - lat) * 19.2;
const X = (lon) => 24 + (lon - 74.8) * 17.8;
const line = (pts) => pts.map((p) => `${X(p.lon).toFixed(1)},${Y(p.lat).toFixed(1)}`).join(' ');

function Journey({ acts, races }) {
  const km = useMemo(() => {
    const from = startOfIST('year');
    return Math.round(acts.filter((a) => RUN_TYPES.includes(a.sport_type) && Date.parse(a.started_at) >= from).reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000);
  }, [acts]);
  const shown = useGlide(km);
  const now = whereAt(km, STOPS), dot = whereAt(shown, STOPS);
  const where = !km ? `At the start in ${STOPS[0].name}` : !now.next ? `You reached ${END.name}` : km === now.at.km ? `In ${now.at.name}` : `Between ${now.at.name} and ${now.next.name}`;
  const text = `My running this year would take me ${now.next ? `${fmt(km)} km from ${STOPS[0].name}, on the way to ${END.name}` : `all the way from ${STOPS[0].name} to ${END.name}`}. Where would yours?\nhttps://runcal.link/routes/`;
  return (
    <section className="card card-pad trip" aria-labelledby="trip-h">
      <svg viewBox="0 0 230 532" role="img" aria-label={`${where}, on the way from ${STOPS[0].name} to ${END.name}`}>
        <polyline className="trip-road" points={line(STOPS)} />
        <polyline className="trip-done" points={line([...STOPS.filter((s) => s.km <= shown), dot])} />
        {STOPS.map((s) => (
          <g key={s.name} className={s.km <= shown ? 'on' : undefined}>
            <circle cx={X(s.lon)} cy={Y(s.lat)} r="4" />
            <text x={X(s.lon) + 13} y={Y(s.lat) + 4}>{s.name}</text>
          </g>
        ))}
        <g className="trip-dot" transform={`translate(${X(dot.lon)} ${Y(dot.lat)})`}><circle className="halo" r="7" /><circle r="7" /></g>
      </svg>
      <div className="trip-side">
        <h2 id="trip-h">{STOPS[0].name} to {END.name}</h2>
        <p className="muted">Where your year’s running puts you. {fmt(END.km)} km, city to city in straight lines.</p>
        <p className="trip-km"><b>{fmt(shown)}</b> km run this year</p>
        <p className="trip-at"><b>{where}</b>{now.next && <span>{fmt(now.next.km - km)} km to {now.next.name}{now.next !== END && ` · ${fmt(END.km - km)} km to ${END.name}`}</span>}</p>
        {races.length > 0 && <p className="trip-races muted">Races on the way: {races.map((c, i) => <span key={c.slug}>{i > 0 && ', '}<Link href={`/city/${c.slug}/`}>{c.name}</Link></span>)}</p>}
        {km > 0 && <a className="btn wa" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" />WhatsApp</a>}
      </div>
    </section>
  );
}

// The squares of the map run or walked through, and the running number. No street or place is drawn.
function Ground({ acts }) {
  const g = useMemo(() => groundOf(acts.filter((a) => a.summary_polyline).map((a) => ({ type: a.sport_type, started_at: a.started_at, pts: decodePolyline(a.summary_polyline) }))), [acts]);
  const e = useMemo(() => numberOf(acts), [acts]);
  const path = (cells) => cells.map(([x, y]) => `M${x + 0.06} ${y + 0.06}h.88v.88h-.88z`).join('');
  if (!g && !e.n) return null;
  const full = g ? g.cells.filter((c) => c[3]) : [];
  return (
    <section className={`card card-pad ground${g ? '' : ' no-map'}`} aria-label="Ground covered and your running number">
      {g && (
        <svg viewBox={`-.5 -.5 ${Math.max(g.w, 8) + 1} ${Math.max(g.h, 8) + 1}`} role="img" aria-label={`${g.total} squares covered`}>
          <path className="old" d={path(g.cells.filter((c) => !c[2]))} /><path className="new" d={path(g.cells.filter((c) => c[2]))} />
          {g.block > 1 && full.length === g.block ** 2 && <path className="block" d={`M${Math.min(...full.map((c) => c[0]))} ${Math.min(...full.map((c) => c[1]))}h${g.block}v${g.block}h-${g.block}z`} />}
        </svg>
      )}
      <div className="trip-side">
        {g && <>
          <h2>Ground you’ve covered</h2>
          <p className="trip-km"><b><Num value={g.total} /></b> {g.total === 1 ? 'square' : 'squares'}</p>
          <p className="muted">Each is about half a kilometre across, coloured in once you run or walk through it. {g.fresh > 0 && <span className="fresh">{g.fresh} new in the last 30 days.</span>}{g.block > 1 && ` Biggest full block: ${g.block} by ${g.block}.`}{g.away > 0 && ` ${g.away} ${g.away === 1 ? 'is' : 'are'} further away, not drawn.`}</p>
        </>}
        {e.n > 0 && <>
          <h2>Your running number</h2>
          <p className="trip-km"><b><Num value={e.n} /></b></p>
          <p className="muted">{e.n === 1 ? 'A day of at least 1 km.' : `${e.n} days of at least ${e.n} km each.`} {e.need} more {e.need === 1 ? 'day' : 'days'} of {e.n + 1} km or longer makes it {e.n + 1}.</p>
        </>}
        <p className="muted small">From the last 12 months. Only you see this.</p>
      </div>
    </section>
  );
}

// The routes run again and again, each run set against the others on the same ground.
function Regulars({ acts }) {
  const all = useMemo(() => regulars(acts.filter((a) => a.summary_polyline && RUN_TYPES.includes(a.sport_type) && a.sport_type !== 'VirtualRun').map((a) => ({ ...a, pts: decodePolyline(a.summary_polyline) }))), [acts]);
  if (!all.length) return null;
  const day = (r) => medDate(istDay(r.at)).split(' ').slice(1, 3).join(' ');
  return (
    <section className="card card-pad regs" aria-labelledby="regs-h">
      <h2 id="regs-h">Your regular routes</h2>
      <p className="muted">Runs over the same ground in the last 12 months, against each other. Only you see this.</p>
      <ul>
        {all.slice(0, 4).map((g) => {
          const xs = g.line.map((p) => p[0]), ys = g.line.map((p) => -p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0, h = Math.max(...ys) - y0, box = Math.max(w, h, 1);
          const slow = Math.max(...g.runs.map((r) => r.pace)), span = slow - g.best.pace || 1, dot = (r, i) => [(i / (g.runs.length - 1)) * 100, 26 - ((slow - r.pace) / span) * 22];
          return (
            <li key={g.runs[0].at}>
              <svg className="regs-map" viewBox="-6 -6 112 112" aria-hidden="true"><polyline points={xs.map((x, i) => `${(((x - x0 + (box - w) / 2) / box) * 100).toFixed(1)},${(((ys[i] - y0 + (box - h) / 2) / box) * 100).toFixed(1)}`).join(' ')} /></svg>
              <div>
                <b>{g.km.toFixed(1)} km, {g.runs.length} times</b>
                <span>Last, {day(g.last)}: {pace(Math.round(g.last.pace))} /km{g.rank === 1 ? ', your best here' : ''}</span>
                {g.rank > 1 && <span className="muted">Best, {day(g.best)}: {pace(Math.round(g.best.pace))} /km</span>}
              </div>
              <svg className="regs-trend" viewBox="-4 0 108 30" role="img" aria-label="Pace each time, faster is higher"><polyline points={g.runs.map((r, i) => dot(r, i).map((v) => v.toFixed(1)).join(',')).join(' ')} />{(([x, y]) => <circle cx={x} cy={y} r="3" />)(dot(g.last, g.runs.length - 1))}</svg>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

const PLAY = 4500, HOLD = 1200;
function Wall({ acts }) {
  const { say } = useSession();
  const [clip, setClip] = useState(null);
  const [filming, setFilming] = useState(false);
  const canvas = useRef(null), raf = useRef(0);

  const routes = useMemo(() => acts.filter((a) => a.summary_polyline).map((a) => ({ type: a.sport_type, pts: decodePolyline(a.summary_polyline) })).reverse(), [acts]);
  const wall = useMemo(() => wallOf(routes), [routes]);
  const sub = useMemo(() => {
    const days = acts.filter((a) => a.summary_polyline).map((a) => istDay(a.started_at)).sort();
    return days.length ? `${medDate(days[0])} to ${medDate(days[days.length - 1])}` : '';
  }, [acts]);
  const n = wall.shapes.length;

  const play = useCallback(() => {
    cancelAnimationFrame(raf.current);
    const x = canvas.current?.getContext('2d');
    if (!x) return;
    const t0 = performance.now();
    const tick = (t) => { const k = Math.min(1, Math.max(0, t - t0) / PLAY); paintWall(x, wall, k, sub); if (k < 1) raf.current = requestAnimationFrame(tick); };
    raf.current = requestAnimationFrame(tick);
  }, [wall, sub]);

  // Finished from the first paint, and played once when it scrolls into view.
  useEffect(() => {
    setClip(null);
    const el = canvas.current;
    if (!el) return undefined;
    paintWall(el.getContext('2d'), wall, 1, sub);
    if (still()) return undefined;
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { io.disconnect(); play(); } }, { threshold: 0.35 });
    io.observe(el);
    return () => { io.disconnect(); cancelAnimationFrame(raf.current); };
  }, [wall, sub, play]);

  const share = async (blob) => { if (await shareCard(blob, 'runcal-routes', 'My routes · runcal.link/routes') === 'saved') say('Saved to your downloads.'); };
  const picture = () => {
    const c = document.createElement('canvas'); [c.width, c.height] = WALL;
    paintWall(c.getContext('2d'), wall, 1, sub);
    c.toBlob(share, 'image/png');
  };
  // Recording outlasts the tap that began it, so a phone's share sheet waits for a second one.
  const canFilm = typeof window !== 'undefined' && !!window.MediaRecorder && !!HTMLCanvasElement.prototype.captureStream;
  const video = async () => {
    if (clip) { share(clip); return; }
    setFilming(true);
    try { setClip(await film(WALL, PLAY + HOLD, (x, t) => paintWall(x, wall, Math.min(1, t / PLAY), sub))); } catch (e) { say(e.message || 'Could not make the video.'); }
    setFilming(false);
  };

  return (
    <section className="card card-pad wall" aria-labelledby="wall-h">
      <h2 id="wall-h">Your routes, drawn</h2>
      <p className="muted">Every route at once, as a picture or a video. Only the shapes: no map, no place names. Made on this device; nothing is uploaded.</p>
      {n > 0 && <>
        <canvas ref={canvas} width={WALL[0]} height={WALL[1]} role="img" aria-label={`${n} ${n === 1 ? 'route' : 'routes'}, each drawn as a line`} />
        <div className="btn-row">
          <button type="button" className="btn primary" onClick={picture}>Share picture</button>
          {canFilm && <button type="button" className="btn" disabled={filming} onClick={video}>{filming ? 'Recording…' : clip ? 'Share video' : 'Make a video'}</button>}
          <button type="button" className="btn" onClick={play}><Icon name="repeat" />Replay</button>
        </div>
      </>}
      {n === 0 && <p>Your next outdoor activity from Strava will be the first one here. COROS and Garmin send RunCal the kilometres, not the route.</p>}
    </section>
  );
}

export default function Routes({ races }) {
  const { user, ready } = useSession();
  const [acts, setActs] = useState(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    setActs(null); setFailed(false);
    if (!supabase || !user) return undefined;
    let gone = false;
    // shortcut: the newest 1,000 of the last year, one read; page it if a runner ever has more.
    supabase.from('runner_activities').select('sport_type, started_at, distance_m, moving_time_s, summary_polyline')
      .gte('started_at', new Date(Date.now() - 366 * 864e5).toISOString()).order('started_at', { ascending: false }).limit(1000)
      .then(({ data, error }) => { if (!gone) { setActs(data || []); setFailed(!!error); } });
    return () => { gone = true; };
  }, [user]);
  if (!ready) return null;
  if (!user) return <section className="card card-pad" style={{ maxWidth: 440 }}><h2>Sign in</h2><SignInForm intro="Drawn from your own activities, so it needs your account." /></section>;
  if (!acts) return <p className="muted">Loading your activities…</p>;
  if (failed) return <p role="alert">Could not read your activities. Reload to try again.</p>;
  // Activities only ever come from Strava, COROS or Garmin: none means nothing connected, or nothing synced yet.
  if (!acts.length) return <section className="card card-pad"><p>Nothing to draw yet. This page fills in once your account is connected and your first activity has come in.</p><p style={{ marginTop: 10 }}><Link className="btn" href="/account/">Open your account</Link></p></section>;
  return (
    <>
      <Dog acts={acts} />
      <Journey acts={acts} races={races} />
      <Ground acts={acts} />
      <Regulars acts={acts} />
      <Wall acts={acts} />
    </>
  );
}
