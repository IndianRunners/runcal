'use client';
// What the race morning is like: a forecast once race day is within reach,
// otherwise what was measured on the same date a year earlier. Air quality
// alongside. Data is fetched in the browser from Open-Meteo; when it has
// nothing for the date, the card does not render.
import { useEffect, useState } from 'react';
import { daysBetween, medDate } from '@/lib/dates';
import { useToday } from '@/components/calendar/RegBadge';

const FORECAST_DAYS = 14, AIR_DAYS = 4;
const q = (o) => Object.entries(o).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const shiftYear = (iso, n) => `${Number(iso.slice(0, 4)) + n}${iso.slice(4)}`;

// US AQI bands.
export function aqiBand(v) {
  if (v <= 50) return ['Good', 'open'];
  if (v <= 100) return ['Moderate', 'soon'];
  if (v <= 150) return ['Unhealthy for sensitive runners', 'closing'];
  if (v <= 200) return ['Unhealthy', 'closing'];
  if (v <= 300) return ['Very unhealthy', 'closing'];
  return ['Hazardous', 'closing'];
}

async function load({ lat, lon }, date, hour, today) {
  const ahead = daysBetween(today, date);
  if (ahead < 0) return null;
  const forecast = ahead <= FORECAST_DAYS;
  // Step back whole years until the date is safely in the record.
  let day = date;
  if (!forecast) { do day = shiftYear(day, -1); while (daysBetween(day, today) < 7); }
  const base = { latitude: lat, longitude: lon, timezone: 'Asia/Kolkata', start_date: day, end_date: day };
  const liveAir = ahead <= AIR_DAYS;
  const [w, a] = await Promise.all([
    get(`https://${forecast ? 'api' : 'archive-api'}.open-meteo.com/v1/${forecast ? 'forecast' : 'archive'}?${q({ ...base, hourly: 'temperature_2m,relative_humidity_2m,apparent_temperature', daily: 'sunrise' })}`),
    forecast && !liveAir ? null : get(`https://air-quality-api.open-meteo.com/v1/air-quality?${q({ ...base, hourly: 'us_aqi,pm2_5' })}`),
  ]);
  const at = (o, k) => { const v = o?.hourly?.[k]?.[hour]; return typeof v === 'number' ? v : null; };
  const temp = at(w, 'temperature_2m');
  if (temp === null) return null;
  return {
    forecast, day, hour,
    temp, feels: at(w, 'apparent_temperature'), humidity: at(w, 'relative_humidity_2m'),
    sunrise: (w.daily?.sunrise?.[0] || '').slice(11, 16) || null,
    aqi: at(a, 'us_aqi'), pm25: at(a, 'pm2_5'),
  };
}

const clock = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;

export default function Conditions({ city, coords, date, startTimes }) {
  // Wait for the browser's own day, so the build day does not cost a second fetch.
  const today = useToday(null);
  const [c, setC] = useState(null);
  const first = Object.values(startTimes || {}).filter((t) => /^\d{2}:\d{2}$/.test(t)).sort()[0] || null;
  const hour = first ? Number(first.slice(0, 2)) : 6;
  useEffect(() => {
    let live = true;
    if (coords && date && today) load(coords, date, hour, today).then((v) => { if (live) setC(v); });
    return () => { live = false; };
  }, [coords, date, hour, today]);

  if (!coords) return null;
  const high = coords.alt >= 1500;
  if (!c && !high) return null;
  const band = c && c.aqi !== null ? aqiBand(c.aqi) : null;
  return (
    <section className="card card-pad cond">
      <h2>Race morning</h2>
      {c && (
        <>
          <p className="muted cond-when">
            {c.forecast ? `Forecast for ${medDate(c.day)}` : `What it was like on ${medDate(c.day)}`}, {clock(c.hour)} in {city}{first ? ', when the first race starts' : ''}.
          </p>
          <dl className="cond-grid">
            <div><dt>Temperature</dt><dd>{Math.round(c.temp)}°C</dd>{c.feels !== null && <small>feels like {Math.round(c.feels)}°C</small>}</div>
            {c.humidity !== null && <div><dt>Humidity</dt><dd>{Math.round(c.humidity)}%</dd></div>}
            {c.sunrise && <div><dt>Sunrise</dt><dd>{c.sunrise}</dd></div>}
            {band && <div><dt>Air quality</dt><dd>{Math.round(c.aqi)}</dd><span className={`reg reg-${band[1]}`}>{band[0]}</span>{c.pm25 !== null && <small>PM2.5 {Math.round(c.pm25)} µg/m³</small>}</div>}
          </dl>
        </>
      )}
      {high && <p className="note">{city} sits at {coords.alt.toLocaleString('en-IN')} m. Arrive a few days early to get used to the altitude.</p>}
      {c && <p className="cond-src">Weather and air quality from <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>.</p>}
    </section>
  );
}
