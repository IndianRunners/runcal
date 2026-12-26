'use client';
// The best hour to run in the next day, from live weather and air, measured against the hour this runner usually goes.
import { useEffect, useState } from 'react';
import { useSession } from '@/components/account/Session';
import { useActivities } from '@/components/account/useAthlete';
import { aqiBand } from '@/components/race/Conditions';
import { hoursAhead, strain, usualHour } from '@/lib/adapt';
import { todayIST } from '@/lib/dates';

const clock = (h) => `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`;
const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
const say = (h) => [`feels ${Math.round(h.feels)}°C`, h.aqi !== null && `AQI ${Math.round(h.aqi)}`, h.rain >= 30 && `rain ${h.rain}%`, !h.light && 'dark'].filter(Boolean).join(' · ');

export default function BestHour({ cities }) {
  const { city, setCity } = useSession();
  const acts = useActivities();
  const here = cities[city] ? city : 'Pune';
  const [hours, setHours] = useState(null); // null while loading, [] when there is nothing
  useEffect(() => {
    let live = true;
    setHours(null);
    const { lat, lon } = cities[here];
    const q = `latitude=${lat}&longitude=${lon}&timezone=Asia/Kolkata&forecast_days=2`;
    Promise.all([
      get(`https://api.open-meteo.com/v1/forecast?${q}&hourly=apparent_temperature,precipitation_probability,is_day`),
      get(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&hourly=us_aqi`),
    ]).then(([w, a]) => {
      if (!live) return;
      const next = new Date(Date.now() + 5.5 * 36e5 + 36e5).toISOString().slice(0, 13); // the next full hour, India clock
      setHours(hoursAhead(w, a, next));
    });
    return () => { live = false; };
  }, [cities, here]);

  const ranked = hours && [...hours].sort((a, b) => strain(a) - strain(b));
  const best = ranked?.[0];
  const usual = usualHour(acts);
  const mine = usual !== null && hours?.find((h) => h.hour === usual);
  const worst = ranked?.length ? strain(ranked.at(-1)) : 0;
  const top = ranked?.slice(0, 3) || [];
  const day = (h) => (h.t.slice(0, 10) === todayIST() ? 'today' : 'tomorrow');
  const band = best && best.aqi !== null ? aqiBand(best.aqi) : null;
  return (
    <div className="tool">
      <label className="field">City<select value={here} onChange={(e) => setCity(e.target.value)}>{Object.keys(cities).map((c) => <option key={c}>{c}</option>)}</select></label>
      {hours === null && <p className="note" role="status">Reading the sky…</p>}
      {hours?.length === 0 && <p className="note" role="status">No forecast right now. Try again in a while.</p>}
      {best && (
        <>
          <section className="card card-pad best">
            <span className="muted">Go {day(best)} at</span>
            <b>{clock(best.hour)}</b>
            <span>{say(best)}{band && <> <span className={`reg reg-${band[1]}`}>{band[0]}</span></>}</span>
            {mine && (mine === best
              ? <span>That is your usual hour. Nothing to change.</span>
              : top.includes(mine) ? <span>Your usual {clock(usual)} is nearly as good: {say(mine)}.</span>
                : <span>Your usual {clock(usual)} is harder: {say(mine)}.</span>)}
          </section>
          <details className="card card-pad hour-list">
            <summary>Every hour</summary>
            <ol className="hours">
              {hours.map((h) => (
                <li key={h.t} className={`${top.includes(h) ? 'easy' : ''} ${h === mine ? 'usual' : ''}`}>
                  <b>{clock(h.hour)}</b>
                  <i style={{ width: `${Math.max(4, 100 - (strain(h) / (worst || 1)) * 92)}%` }} aria-hidden="true" />
                  <small>{h === mine ? 'your usual · ' : ''}{say(h)}</small>
                </li>
              ))}
            </ol>
            <p className="src">A longer bar is an easier hour: cooler, cleaner, drier, in daylight.</p>
          </details>
          <p className="src">A guide, not medical advice. Data from <a href="https://open-meteo.com/" target="_blank" rel="noopener noreferrer">Open-Meteo</a>.</p>
        </>
      )}
    </div>
  );
}
