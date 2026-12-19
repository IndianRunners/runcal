'use client';
// The road to this race: what the runner has actually done, read from their own
// Strava runs.
//
// It reports and does not coach. No predicted finish, no "you will be ready",
// no plan, no advice.
//
// Two windows. The one that matters is since the race was added to the
// calendar. When that is empty it shows the last 90 days instead, labelled as
// what it is, so the block is not a dead box on day one. The moment a run lands
// inside the real window, the block switches to it on its own.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { medDate, daysBetween, todayIST, istDay, startOfIST } from '@/lib/dates';
import BuildTimeline from '@/components/runs/BuildTimeline';
import { RUN_TYPES } from '@/lib/plan';

const CACHE_MS = 10 * 60 * 1000;
const DAY = 86400000;
// v2: the first cache shape held a since-only window, which would hide the 90
// day fallback for ten minutes after this shipped.
const cacheKey = (uid, since) => `runcal:road:v2:${uid}:${since}`;

// The window starts at a timestamp; the runner reads a date, and the date they
// remember is the one on their own clock, not UTC's.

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
// own ten-minute gap, so a cold cache costs no Strava request.
async function askForSync() {
  try {
    const { data } = await supabase.auth.getSession();
    const token = data.session?.access_token;
    if (!token) return;
    await fetch('/strava/?action=sync', { headers: { authorization: `Bearer ${token}` } });
  } catch { /* the cached rows still render */ }
}

// One bar per week, anchored on the Monday of the week the window opens, and
// the last twelve at most. No smoothing, no projection.
export function weekly(rows, fromIso) {
  // Monday 00:00 in India, not in UTC: a 05:00 IST Monday run belongs to the new week.
  const monday = startOfIST('week', Date.parse(fromIso));
  const buckets = [];
  const now = Date.now();
  for (let t = monday; t <= now; t += 7 * DAY) buckets.push({ at: t, km: 0 });
  if (!buckets.length) buckets.push({ at: monday, km: 0 });
  for (const r of rows) {
    const i = Math.floor((Date.parse(r.started_at) - monday) / (7 * DAY));
    if (i >= 0 && i < buckets.length) buckets[i].km += Number(r.distance_m || 0) / 1000;
  }
  return buckets.slice(-12);
}

export function decodePolyline(str) {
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
  bg: '#f6f5f1', ink: '#121417', muted: '#737981', line: '#e3e2dc', accent: '#df4f25',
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

function drawCard({ name, date, daysToGo, km, count, polyline, label }) {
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
  wrap(ctx, label, W - 160, 2).forEach((l, i) => ctx.fillText(l, 80, y + 330 + i * 38));

  const pts = decodePolyline(polyline);
  const top = y + 400, bottom = H - 150;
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
    // The block reads Strava runs and nothing else. A runner who has not
    // connected Strava has none to read, and "no runs logged" would be said to
    // someone who may run every day: show nothing instead.
    const { data: conn } = await supabase.from('strava_connections').select('revoked').maybeSingle();
    if (!conn || conn.revoked) { setSince(null); return; }
    const from = stamps.sort()[0];
    setSince(from);

    const cached = readCache(user.id, from);
    if (cached) { setRows(cached); return; }

    // One read covers both windows: the real one, and the 90 days the block
    // falls back to when the real one is empty.
    const ninety = new Date(Date.now() - 90 * DAY).toISOString();
    const earliest = Date.parse(from) < Date.parse(ninety) ? from : ninety;

    const read = async () => {
      const { data } = await supabase
        .from('runner_activities')
        .select('strava_activity_id, name, started_at, distance_m, summary_polyline')
        .in('sport_type', RUN_TYPES)
        .gte('started_at', earliest)
        .order('started_at', { ascending: false })
        // Every run in the window counts: a cap here under-reported the runners who run most.
        .limit(2000);
      return data || [];
    };

    let got = await read();
    if (!got.length) { await askForSync(); got = await read(); }
    writeCache(user.id, from, got);
    setRows(got);
  }, [user, enabled, editionId, raceId]);

  useEffect(() => { load(); }, [load]);

  const view = useMemo(() => {
    if (!rows || !since) return null;
    const sinceMs = Date.parse(since);
    const ninetyMs = Date.now() - 90 * DAY;
    const inWindow = rows.filter((r) => Date.parse(r.started_at) >= sinceMs);
    const recent = rows.filter((r) => Date.parse(r.started_at) >= ninetyMs);
    const mode = inWindow.length ? 'since' : (recent.length ? 'recent' : 'empty');
    const list = mode === 'since' ? inWindow : recent;
    const km = list.reduce((n, r) => n + Number(r.distance_m || 0), 0) / 1000;
    const longest = list.reduce((a, b) => (Number(b.distance_m || 0) > Number(a?.distance_m || -1) ? b : a), null);
    const from = mode === 'since' ? since : new Date(ninetyMs).toISOString();
    return { mode, count: list.length, km, longest, last: list[0] || null, weeks: weekly(list, from) };
  }, [rows, since]);

  if (!user || !enabled || !since || !view) return null;

  const daysToGo = date ? daysBetween(todayIST(), date) : null;
  const sinceDay = medDate(istDay(since));
  const sinceLabel = view.mode === 'since'
    ? `Runs since you added it on ${sinceDay}.`
    : `Runs in the 90 days before you added it on ${sinceDay}.`;
  const maxWeek = Math.max(1, ...view.weeks.map((w) => w.km));

  const save = () => {
    const canvas = drawCard({
      name, date, daysToGo, km: view.km, count: view.count,
      polyline: view.longest?.summary_polyline, label: sinceLabel,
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

      {view.mode === 'empty' ? (
        <p className="road-empty">
          No runs logged since you added this race on {sinceDay}, or in the last 90 days. Nothing to show until you run.
        </p>
      ) : (
        <>
          <dl className="road-facts">
            <div><dt>Runs</dt><dd>{view.count}</dd></div>
            <div><dt>Total</dt><dd>{view.km.toFixed(1)} km</dd></div>
            <div><dt>Longest</dt><dd>{(Number(view.longest?.distance_m || 0) / 1000).toFixed(2)} km</dd></div>
            <div>
              <dt>Last run</dt>
              <dd>
                {view.last ? `${medDate(istDay(view.last.started_at))} · ${(Number(view.last.distance_m || 0) / 1000).toFixed(2)} km` : '—'}
              </dd>
            </div>
          </dl>

          <div className="road-bars">
            {view.weeks.map((w) => (
              <span key={w.at} className="road-bar" title={`Week of ${medDate(istDay(new Date(w.at).toISOString()))}: ${w.km.toFixed(1)} km`}>
                <i style={{ height: `${Math.max(2, (w.km / maxWeek) * 100)}%` }} data-empty={w.km === 0 ? '1' : '0'} />
              </span>
            ))}
          </div>

          <p className="road-note muted">
            {view.mode === 'since'
              ? `Your own runs since ${sinceDay}, one bar per week.`
              : `Your last 90 days, before you added this race on ${sinceDay}. It switches to runs since you added it as soon as you log one.`}
          </p>

          <div className="road-actions">
            <button type="button" className="btn" onClick={save}>Save the card</button>
            {note && <span className="muted" role="status">{note}</span>}
          </div>
        </>
      )}
      <BuildTimeline date={date} />
    </section>
  );
}
