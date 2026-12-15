'use client';
// The road to this race: what the runner has actually done since they put this
// race on their calendar, read from their own Strava runs.
//
// It reports and does not coach. No predicted finish, no "you will be ready",
// no plan, no advice. When there is nothing logged it says so instead of
// dressing zeros up as progress.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { medDate, daysBetween, todayIST } from '@/lib/dates';

// The window starts at a timestamp; the runner reads a date, and the date they
// remember is the one on their own clock, not UTC's.
const istDay = (iso) => new Date(Date.parse(iso) + 330 * 60000).toISOString().slice(0, 10);

// The server already refuses to talk to Strava more than once every ten
// minutes, so a cached read for the same window costs nothing and a reload
// never spends rate limit.
const CACHE_MS = 10 * 60 * 1000;
const cacheKey = (uid, since) => `runcal:road:${uid}:${since}`;

function readCache(uid, since) {
  try {
    const raw = localStorage.getItem(cacheKey(uid, since));
    if (!raw) return null;
    const v = JSON.parse(raw);
    if (!v || !Array.isArray(v.rows) || Date.now() - v.at > CACHE_MS) return null;
    return v.rows;
  } catch { return null; }
}

function writeCache(uid, since, rows) {
  try { localStorage.setItem(cacheKey(uid, since), JSON.stringify({ at: Date.now(), rows })); } catch {}
}

// Ask the function for a sync through our own host. It is a no-op inside its
// own ten-minute gap, so calling it on a cold cache costs no Strava request.
async function askForSync() {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch('/strava/?action=sync', { headers: { authorization: `Bearer ${token}` } });
  } catch { /* the cached rows still render */ }
}

// One bar per week, anchored on the Monday of the week the race was added, and
// the last twelve at most. No smoothing, no projection.
function weekly(rows, since) {
  const monday = new Date(since);
  monday.setUTCHours(0, 0, 0, 0);
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  const buckets = [];
  const now = Date.now();
  for (let t = monday.getTime(); t <= now; t += 7 * 86400000) buckets.push({ at: t, km: 0 });
  if (!buckets.length) buckets.push({ at: monday.getTime(), km: 0 });
  for (const r of rows) {
    const i = Math.floor((Date.parse(r.started_at) - monday.getTime()) / (7 * 86400000));
    if (i >= 0 && i < buckets.length) buckets[i].km += Number(r.distance_m || 0) / 1000;
  }
  return buckets.slice(-12);
}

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

// The card is drawn in the site's own light palette, whatever the reader's
// device is set to: a shared image should not depend on the viewer's theme.
const CARD = {
  bg: '#f6f5f1', surface: '#ffffff', ink: '#121417', muted: '#737981',
  line: '#e3e2dc', accent: '#df4f25',
};

function wrap(ctx, text, maxWidth, maxLines) {
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const next = line ? `${line} ${w}` : w;
    if (ctx.measureText(next).width > maxWidth && line) { lines.push(line); line = w; } else line = next;
    if (lines.length === maxLines) break;
  }
  if (line && lines.length < maxLines) lines.push(line);
  return lines;
}

function drawCard({ name, date, daysToGo, km, count, polyline, sinceLabel }) {
  const W = 1080, H = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext('2d');
  const family = getComputedStyle(document.body).fontFamily || 'system-ui, sans-serif';
  const font = (size, weight = 400) => `${weight} ${size}px ${family}`;

  ctx.fillStyle = CARD.bg;
  ctx.fillRect(0, 0, W, H);

  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = CARD.muted;
  ctx.font = font(28, 600);
  ctx.letterSpacing = '8px';
  ctx.fillText('ROAD TO', 80, 148);
  ctx.letterSpacing = '0px';

  ctx.fillStyle = CARD.ink;
  ctx.font = font(88, 700);
  const lines = wrap(ctx, name, W - 160, 2);
  lines.forEach((l, i) => ctx.fillText(l, 80, 268 + i * 100));

  let y = 268 + lines.length * 100;
  ctx.fillStyle = CARD.muted;
  ctx.font = font(34, 400);
  const when = [date ? medDate(date) : 'Date to be announced', daysToGo !== null && daysToGo >= 0 ? `${daysToGo} ${daysToGo === 1 ? 'day' : 'days'} to go` : null].filter(Boolean).join(' · ');
  ctx.fillText(when, 80, y);
  y += 40;

  // The numbers, straight from the runs in the window.
  ctx.fillStyle = CARD.accent;
  ctx.font = font(150, 700);
  const kmText = km >= 100 ? km.toFixed(0) : km.toFixed(1);
  ctx.fillText(kmText, 74, y + 190);
  const kmW = ctx.measureText(kmText).width;
  ctx.fillStyle = CARD.muted;
  ctx.font = font(32, 400);
  ctx.fillText('km', 80 + kmW + 12, y + 190);

  ctx.fillStyle = CARD.ink;
  ctx.font = font(56, 700);
  ctx.fillText(`${count} ${count === 1 ? 'run' : 'runs'}`, 80, y + 280);
  ctx.fillStyle = CARD.muted;
  ctx.font = font(30, 400);
  ctx.fillText(sinceLabel, 80, y + 330);

  // The shape of the longest run in the window, scaled to the space left.
  const pts = decodePolyline(polyline);
  const top = y + 380, bottom = H - 150;
  if (pts.length > 1 && bottom - top > 160) {
    const lats = pts.map((p) => p[0]), lons = pts.map((p) => p[1]);
    const minLat = Math.min(...lats), maxLat = Math.max(...lats);
    const minLon = Math.min(...lons), maxLon = Math.max(...lons);
    const boxW = W - 160, boxH = bottom - top;
    const scale = Math.min(boxW / Math.max(1e-6, maxLon - minLon), boxH / Math.max(1e-6, maxLat - minLat));
    const drawW = (maxLon - minLon) * scale, drawH = (maxLat - minLat) * scale;
    const x0 = 80 + (boxW - drawW) / 2, y0 = top + (boxH - drawH) / 2;
    ctx.strokeStyle = CARD.accent;
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    pts.forEach(([la, lo], i) => {
      const px = x0 + (lo - minLon) * scale;
      const py = y0 + (maxLat - la) * scale;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();
  }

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

export default function RoadToRace({ raceId, editionId, slug, name, date }) {
  const { user, enabled } = useSession();
  const [since, setSince] = useState(null);
  const [rows, setRows] = useState(null);
  const [note, setNote] = useState(null);
  const canvasRef = useRef(null);

  const load = useCallback(async () => {
    if (!supabase || !user || !enabled) return;
    // "Added to the calendar" means either the reminder or the going mark, so
    // the window starts at whichever came first.
    const stamps = [];
    if (editionId) {
      const { data } = await supabase.from('rsvps').select('created_at').eq('edition_id', editionId).maybeSingle();
      if (data?.created_at) stamps.push(data.created_at);
    }
    if (raceId) {
      const { data } = await supabase.from('follows').select('created_at').eq('race_id', raceId).maybeSingle();
      if (data?.created_at) stamps.push(data.created_at);
    }
    if (!stamps.length) { setSince(null); return; }
    const from = stamps.sort()[0];
    setSince(from);

    const cached = readCache(user.id, from);
    if (cached) { setRows(cached); return; }

    const read = async () => {
      const { data } = await supabase
        .from('strava_activities')
        .select('strava_activity_id, name, started_at, distance_m, summary_polyline')
        .gte('started_at', from)
        .order('started_at', { ascending: false })
        .limit(60);
      return data || [];
    };

    let got = await read();
    if (!got.length) { await askForSync(); got = await read(); }
    writeCache(user.id, from, got);
    setRows(got);
  }, [user, enabled, editionId, raceId]);

  useEffect(() => { load(); }, [load]);

  const stats = useMemo(() => {
    if (!rows) return null;
    const km = rows.reduce((n, r) => n + Number(r.distance_m || 0), 0) / 1000;
    const longest = rows.reduce((a, b) => (Number(b.distance_m || 0) > Number(a?.distance_m || -1) ? b : a), null);
    return { count: rows.length, km, longest, last: rows[0] || null, weeks: since ? weekly(rows, since) : [] };
  }, [rows, since]);

  if (!user || !enabled || !since || !stats) return null;

  const daysToGo = date ? daysBetween(todayIST(), date) : null;
  const sinceDay = istDay(since);
  const sinceLabel = `since you added it on ${medDate(sinceDay)}`;
  const maxWeek = Math.max(1, ...stats.weeks.map((w) => w.km));

  const save = () => {
    const canvas = drawCard({
      name,
      date,
      daysToGo,
      km: stats.km,
      count: stats.count,
      polyline: stats.longest?.summary_polyline,
      sinceLabel: `Runs ${sinceLabel}.`,
    });
    canvas.toBlob((blob) => {
      if (!blob) { setNote('Could not make the image on this device.'); return; }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `runcal-road-to-${slug}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      setNote('Saved. Check your downloads.');
    }, 'image/png');
  };

  return (
    <section className="card road" aria-labelledby="road-title">
      <div className="road-head">
        <h2 id="road-title">Road to {name}</h2>
        {daysToGo !== null && daysToGo >= 0 && (
          <span className="road-days">{daysToGo === 0 ? 'Race day' : `${daysToGo} ${daysToGo === 1 ? 'day' : 'days'} to go`}</span>
        )}
      </div>

      {stats.count === 0 ? (
        <p className="road-empty">
          No runs logged since you added this race on {medDate(sinceDay)}. Nothing to show until you run.
        </p>
      ) : (
        <>
          <dl className="road-facts">
            <div><dt>Runs</dt><dd>{stats.count}</dd></div>
            <div><dt>Total</dt><dd>{stats.km.toFixed(1)} km</dd></div>
            <div><dt>Longest</dt><dd>{(Number(stats.longest?.distance_m || 0) / 1000).toFixed(2)} km</dd></div>
            <div>
              <dt>Last run</dt>
              <dd>
                {stats.last ? `${medDate(stats.last.started_at.slice(0, 10))} · ${(Number(stats.last.distance_m || 0) / 1000).toFixed(2)} km` : '—'}
              </dd>
            </div>
          </dl>

          <div className="road-bars">
            {stats.weeks.map((w, i) => (
              <span key={w.at} className="road-bar" title={`Week of ${medDate(new Date(w.at).toISOString().slice(0, 10))}: ${w.km.toFixed(1)} km`}>
                <i style={{ height: `${Math.max(2, (w.km / maxWeek) * 100)}%` }} data-empty={w.km === 0 ? '1' : '0'} />
              </span>
            ))}
          </div>
          <p className="road-note muted">
            Your own runs since {medDate(sinceDay)}, one bar per week.
          </p>

          <div className="road-actions">
            <button type="button" className="btn" onClick={save}>Save the card</button>
            {note && <span className="muted" role="status">{note}</span>}
          </div>
        </>
      )}
      <canvas ref={canvasRef} width="1080" height="1350" hidden />
    </section>
  );
}
