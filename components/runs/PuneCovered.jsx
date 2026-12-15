'use client';
// Pune covered: the squares of the city this runner has actually run through,
// from their own Strava polylines. Cells, not streets, and only ever their own
// data.
//
// The history is read one page at a time through the function, which writes each
// page into the runner's own cached activities, so a reload resumes instead of
// starting again. Nothing here polls Strava on a timer.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';

// The city as a fixed box. A cell is 0.005 degrees on a side, about 550 m here.
const BOX = { minLat: 18.35, maxLat: 18.7, minLon: 73.72, maxLon: 74.05 };
const CELL = 0.005;
const COLS = Math.round((BOX.maxLon - BOX.minLon) / CELL);
const ROWS = Math.round((BOX.maxLat - BOX.minLat) / CELL);
const CELLS = COLS * ROWS;

const CACHE_MS = 24 * 60 * 60 * 1000;
const CACHE_KEY = (uid) => `runcal:covered:v1:${uid}`;
const PER_PAGE = 200;

function decodePolyline(str) {
  if (!str) return [];
  const out = [];
  let i = 0, lat = 0, lon = 0;
  while (i < str.length) {
    for (const axis of [0, 1]) {
      let shift = 0, result = 0, byte;
      do {
        byte = str.charCodeAt(i++) - 63;
        result |= (byte & 0x1f) << shift;
        shift += 5;
      } while (byte >= 0x20);
      const delta = result & 1 ? ~(result >> 1) : result >> 1;
      if (axis === 0) lat += delta; else lon += delta;
    }
    out.push([lat / 1e5, lon / 1e5]);
  }
  return out;
}

// Every cell the line passes through, walked in small steps so a long straight
// segment cannot skip a square between its ends.
function claim(cells, points) {
  const step = CELL / 4;
  for (let i = 1; i < points.length; i += 1) {
    const [lat1, lon1] = points[i - 1];
    const [lat2, lon2] = points[i];
    const n = Math.max(1, Math.ceil(Math.max(Math.abs(lat2 - lat1), Math.abs(lon2 - lon1)) / step));
    for (let s = 0; s <= n; s += 1) {
      const lat = lat1 + ((lat2 - lat1) * s) / n;
      const lon = lon1 + ((lon2 - lon1) * s) / n;
      if (lat < BOX.minLat || lat > BOX.maxLat || lon < BOX.minLon || lon > BOX.maxLon) continue;
      const row = Math.floor((lat - BOX.minLat) / CELL);
      const col = Math.floor((lon - BOX.minLon) / CELL);
      if (row >= 0 && row < ROWS && col >= 0 && col < COLS) cells.add(row * COLS + col);
    }
  }
}

function readCache(uid) {
  try {
    const raw = localStorage.getItem(CACHE_KEY(uid));
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || !Array.isArray(v.cells) || Date.now() - v.at > CACHE_MS) return null;
    return { ...v, cells: new Set(v.cells) };
  } catch { return null; }
}

function writeCache(uid, data) {
  try {
    localStorage.setItem(CACHE_KEY(uid), JSON.stringify({ ...data, cells: [...data.cells], at: Date.now() }));
  } catch { /* a full quota just means the next load recomputes */ }
}

async function token() {
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? '';
}

const CARD = { bg: '#f6f5f1', ink: '#121417', muted: '#737981', line: '#e3e2dc', accent: '#df4f25', sunk: '#eceae4' };

function drawGrid(ctx, cells, x, y, w, h) {
  const cw = w / COLS, ch = h / ROWS;
  ctx.fillStyle = CARD.sunk;
  for (let r = 0; r < ROWS; r += 1) for (let c = 0; c < COLS; c += 1) if (!cells.has(r * COLS + c)) ctx.fillRect(x + c * cw, y + r * ch, cw - 0.6, ch - 0.6);
  ctx.fillStyle = CARD.accent;
  for (const i of cells) {
    const r = Math.floor(i / COLS), c = i % COLS;
    ctx.fillRect(x + c * cw, y + r * ch, cw - 0.6, ch - 0.6);
  }
}

function drawCard({ cells, runs, km }) {
  const W = 1080, H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const family = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  const font = (size, weight = 400) => `${weight} ${size}px ${family}`;

  ctx.fillStyle = CARD.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.fillStyle = CARD.muted;
  ctx.font = font(28, 600);
  ctx.letterSpacing = '8px';
  ctx.fillText('PUNE COVERED', 80, 148);
  ctx.letterSpacing = '0px';

  const share = (cells.size / CELLS) * 100;
  ctx.fillStyle = CARD.accent;
  ctx.font = font(150, 700);
  ctx.fillText(String(cells.size), 74, 320);
  ctx.fillStyle = CARD.muted;
  ctx.font = font(32, 400);
  ctx.fillText(`squares of ${CELLS} · ${share < 1 ? share.toFixed(2) : share.toFixed(1)}% of the grid`, 80, 370);
  ctx.fillStyle = CARD.ink;
  ctx.font = font(48, 700);
  ctx.fillText(`${runs} ${runs === 1 ? 'run' : 'runs'} · ${km.toFixed(0)} km`, 80, 440);

  // The grid keeps the city's own proportions: one cell is square on the ground.
  const top = 520, bottom = H - 150;
  const boxW = W - 160, boxH = bottom - top;
  const scale = Math.min(boxW / COLS, boxH / ROWS);
  const gw = COLS * scale, gh = ROWS * scale;
  drawGrid(ctx, cells, 80 + (boxW - gw) / 2, top + (boxH - gh) / 2, gw, gh);

  ctx.strokeStyle = CARD.line;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, H - 112);
  ctx.lineTo(W - 80, H - 112);
  ctx.stroke();
  ctx.fillStyle = CARD.muted;
  ctx.font = font(28, 400);
  ctx.fillText('runcal.link', 80, H - 64);
  ctx.textAlign = 'right';
  ctx.fillText('From Strava', W - 80, H - 64);
  ctx.textAlign = 'left';

  return canvas;
}

export default function PuneCovered() {
  const { user, enabled } = useSession();
  const [cells, setCells] = useState(null);
  const [runs, setRuns] = useState(0);
  const [km, setKm] = useState(0);
  const [progress, setProgress] = useState(null); // { read, total }
  const [note, setNote] = useState(null);
  const canvasRef = useRef(null);
  const busy = useRef(false);

  const paint = useCallback((set) => {
    const el = canvasRef.current;
    if (!el) return;
    const ctx = el.getContext('2d');
    ctx.clearRect(0, 0, el.width, el.height);
    drawGrid(ctx, set, 0, 0, el.width, el.height);
  }, []);

  const load = useCallback(async () => {
    if (!supabase || !user || !enabled || busy.current) return;
    busy.current = true;
    try {
      const cached = readCache(user.id);
      if (cached) { setCells(cached.cells); setRuns(cached.runs); setKm(cached.km); setProgress(null); busy.current = false; return; }

      const t = await token();
      if (!t) { busy.current = false; return; }
      const headers = { authorization: `Bearer ${t}` };

      // Read the history a page at a time. The function writes each page into
      // the runner's cached activities, so this resumes after a reload.
      let page = 1;
      let total = null;
      let read = 0;
      for (; page <= 25; page += 1) {
        const res = await fetch(`/strava/?action=backfill&page=${page}`, { headers });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) { setNote(body.error || 'Strava did not answer. Try again in a few minutes.'); break; }
        read = body.stored ?? read;
        if (total === null && typeof body.totalRuns === 'number') total = body.totalRuns;
        setProgress({ read, total });
        if ((body.fetched ?? 0) < PER_PAGE) break;
        await new Promise((r) => setTimeout(r, 400));
      }

      const { data } = await supabase
        .from('strava_activities')
        .select('strava_activity_id, started_at, distance_m, summary_polyline')
        .order('started_at', { ascending: false })
        .limit(2000);
      const rows = data || [];
      const set = new Set();
      let distance = 0;
      for (const r of rows) {
        distance += Number(r.distance_m || 0);
        claim(set, decodePolyline(r.summary_polyline));
      }
      const summary = { runs: rows.length, km: distance / 1000 };
      writeCache(user.id, { ...summary, cells: set });
      setCells(set);
      setRuns(summary.runs);
      setKm(summary.km);
      setProgress({ read: rows.length, total: rows.length });
    } catch {
      setNote('Could not read your runs just now.');
    } finally {
      busy.current = false;
    }
  }, [user, enabled]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (cells) paint(cells); }, [cells, paint]);

  const share = useMemo(() => (cells ? (cells.size / CELLS) * 100 : 0), [cells]);

  if (!user || !enabled) return null;

  const save = () => {
    if (!cells) return;
    const canvas = drawCard({ cells, runs, km });
    canvas.toBlob((blob) => {
      if (!blob) { setNote('Could not make the image on this device.'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'runcal-pune-covered.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setNote('Saved. Check your downloads.');
    }, 'image/png');
  };

  return (
    <section className="card covered" aria-labelledby="covered-title">
      <div className="road-head">
        <h2 id="covered-title">Pune covered</h2>
        {cells && <span className="road-days">{share < 1 ? share.toFixed(2) : share.toFixed(1)}% of the grid</span>}
      </div>

      {progress && progress.total && progress.read < progress.total && (
        <p className="road-note muted" role="status">
          Reading your history: {progress.read} of {progress.total} runs so far, {Math.max(0, progress.total - progress.read)} to go.
        </p>
      )}

      <canvas ref={canvasRef} width={COLS * 10} height={ROWS * 10} className="covered-map" aria-label="Squares of Pune you have run through" />

      {cells ? (
        <>
          <dl className="road-facts">
            <div><dt>Squares</dt><dd>{cells.size}</dd></div>
            <div><dt>Of</dt><dd>{CELLS}</dd></div>
            <div><dt>Runs read</dt><dd>{runs}</dd></div>
            <div><dt>Distance</dt><dd>{km.toFixed(0)} km</dd></div>
          </dl>
          <div className="road-actions">
            <button type="button" className="btn" onClick={save}>Save the card</button>
            {note && <span className="muted" role="status">{note}</span>}
          </div>
        </>
      ) : (
        <p className="road-note muted">{note || 'Reading your runs…'}</p>
      )}
    </section>
  );
}
