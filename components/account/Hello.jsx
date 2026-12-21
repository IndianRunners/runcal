'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { daysBetween, istDay, startOfIST, todayIST } from '@/lib/dates';
import { dayStreak, weekStreak, weekPlan, raceFor, RUN_TYPES } from '@/lib/plan';
import { myActivities } from '@/components/account/Goals';
import { recap } from '@/lib/recap';
import { birthdayGoal } from '@/lib/birthday';
import { celebrate } from '@/lib/fx';
import { goalOf } from '@/components/account/Training';
import Num from '@/components/ui/Num';

const MARK = { Run: '🏃', VirtualRun: '🏃', TrailRun: '⛰️', Ride: '🚴', VirtualRide: '🚴', GravelRide: '🚴', MountainBikeRide: '🚵', EBikeRide: '🚴', Walk: '🚶', Hike: '🥾', Swim: '🏊', WeightTraining: '🏋️', Crossfit: '🏋️', Yoga: '🧘' };
const k1 = (m) => (m / 1000).toFixed(1).replace(/\.0$/, '');
// A pool swim logged without a distance shows its minutes instead.
const one = (a) => `${MARK[a.sport_type] || '✨'} ${Number(a.distance_m) > 0 ? `${k1(a.distance_m)} km` : `${Math.round(Number(a.moving_time_s || 0) / 60)} min`}`;

function greet(now) {
  const h = new Date(now + 330 * 60000).getUTCHours();
  return h >= 5 && h < 12 ? ['Good morning', '☀️'] : h >= 12 && h < 17 ? ['Good afternoon', '🌤️'] : h >= 17 && h < 22 ? ['Good evening', '🌇'] : ['Hello, night owl', '🌙'];
}

// Dashboard parts a runner can hide (Account's Customize). All on, except these until picked.
const OFF = new Set(['t_year']);
export const dashOn = (dash, k) => (OFF.has(k) ? dash[k] === true : dash[k] !== false);

export default function Hello({ ahead, dash = {} }) {
  const show = (k) => dashOn(dash, k);
  const next = ahead[0] || null;
  const { user, profile } = useSession();
  const [data, setData] = useState(undefined);
  const [bday, setBday] = useState(null);
  useEffect(() => {
    if (!supabase || !user) return;
    Promise.all([
      supabase.from('strava_connections').select('revoked, goals, prefs').maybeSingle(),
      myActivities(user.id),
      supabase.from('profile_private').select('birthday, bday_goal').maybeSingle(),
    ]).then(([c, acts, b]) => {
      setBday(b.data || null);
      // COROS or Garmin alone fills it too: their runs are in runner_activities as well.
      const conn = c.data && !c.data.revoked ? c.data : null;
      setData(conn || acts.length ? { conn: conn || {}, acts } : null);
    }).catch(() => setData(null));
  }, [user]);

  const now = Date.now();
  const [hi, sun] = greet(now);
  const first = (profile?.display_name || '').trim().split(/\s+/)[0];
  const today = todayIST(now);
  const days = next ? daysBetween(today, next.date) : null;

  const acts = data?.acts ?? [];
  const times = acts.map((a) => Date.parse(a.started_at));
  const todays = acts.filter((a) => istDay(a.started_at) === today);
  const ds = dayStreak(times, now), ws = weekStreak(times, now);
  const wk = startOfIST('week', now);
  const weekRunKm = acts.filter((a) => RUN_TYPES.includes(a.sport_type) && Date.parse(a.started_at) >= wk).reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;
  const yr = startOfIST('year', now);
  const yearActs = acts.filter((a) => Date.parse(a.started_at) >= yr);
  const yearRunKm = yearActs.filter((a) => RUN_TYPES.includes(a.sport_type)).reduce((s, a) => s + Number(a.distance_m || 0), 0) / 1000;
  const yearH = yearActs.reduce((s, a) => s + Number(a.moving_time_s || 0), 0) / 3600;
  const weekH = acts.filter((a) => Date.parse(a.started_at) >= wk).reduce((s, a) => s + Number(a.moving_time_s || 0), 0) / 3600;
  const goal = goalOf(data?.conn.prefs?.race_goal);
  const wp = data ? weekPlan(acts, goal?.km ? goal : null, raceFor(goal, ahead), now) : null;
  const target = wp && !wp.starts ? wp.rows[0].km : data?.conn.goals?.run?.week_km || null;

  // What stands out this week, against their own past weeks (lib/recap.js).
  const best = data ? recap(acts, 'week', false, now).said[0] : null;
  const bg = birthdayGoal(bday?.birthday, bday?.bday_goal, acts, now);
  // One confetti burst on the birthday, the first time the dashboard opens that day.
  useEffect(() => {
    if (!bg?.isDay) return;
    const key = `runcal-bday-${today}`;
    try { if (localStorage.getItem(key)) return; localStorage.setItem(key, '1'); } catch {}
    setTimeout(() => celebrate(), 400);
  }, [bg?.isDay, today]);
  const line = bg?.isDay ? `Happy birthday${first ? `, ${first}` : ''}! 🎂 ${bg.done >= bg.target ? 'Goal done.' : `Today: ${bg.what}.`}`
    : days !== null && days <= 7 ? (days === 0 ? 'Race day. Go get it.' : 'Race week. Easy does it.')
    : ds >= 2 && !todays.length ? `🔥 ${ds} days in a row. Today keeps it going.`
    : best ? `${best}.`
    : target && weekRunKm >= target ? `Week done: ${k1(weekRunKm * 1000)} of ${target} km. 💪`
    : target && weekRunKm > 0 ? `${k1((target - weekRunKm) * 1000)} km to your ${target} km week.`
    : todays.length ? 'You moved today. Lovely.' : 'One step is a start.';

  return (
    <section className="hello" aria-label="Today">
      <h1><span aria-hidden="true">{sun}</span> {hi}{first ? `, ${first}` : ''}</h1>
      <p className="hello-line">{data === undefined ? '\u00a0' : line}</p>
      <div className="hello-tiles">
        {data && show('t_today') && (
          <div className="hello-tile">
            <span>Today</span>
            <b>{todays.length ? one(todays[0]) : 'Not yet'}</b>
            <small>{todays.length > 1 ? `+ ${todays.slice(1).map(one).join(', ')}` : todays.length ? 'on Strava' : 'Rest counts too'}</small>
          </div>
        )}
        {data && show('t_streak') && (
          <div className="hello-tile">
            <span>Streak</span>
            <b>{ds ? <>🔥 <Num value={ds} /> {ds === 1 ? 'day' : 'days'}</> : '—'}</b>
            <small>{ws ? `${ws} ${ws === 1 ? 'week' : 'weeks'} in a row` : 'Start one today'}</small>
          </div>
        )}
        {data && show('t_week') && (
          <div className="hello-tile">
            <span>This week</span>
            {target || acts.some((a) => RUN_TYPES.includes(a.sport_type)) ? <>
              <b><Num value={Number(k1(weekRunKm * 1000))} digits={1} />{target ? <i> / {target}</i> : ''} km</b>
              {target ? <span className="hello-bar"><i style={{ width: `${Math.min(100, (weekRunKm / target) * 100)}%` }} /></span>
                : <small>{weekH.toFixed(1).replace(/\.0$/, '')} h moving</small>}
            </> : <>
              {/* Not a runner this year: their week in time, not an empty 0 km. */}
              <b>{weekH.toFixed(1).replace(/\.0$/, '')} h</b>
              <small>moving</small>
            </>}
          </div>
        )}
        {data && show('t_year') && (
          <div className="hello-tile">
            <span>{new Date(now + 330 * 60000).getUTCFullYear()} so far</span>
            <b>{yearRunKm > 0 ? <><Num value={Math.round(yearRunKm)} /> km</> : `${Math.round(yearH)} h`}</b>
            <small>{yearActs.length} {yearActs.length === 1 ? 'activity' : 'activities'}</small>
          </div>
        )}
        {bg && show('birthday') && (
          <div className="hello-tile bday-tile">
            <span>Birthday</span>
            <b>{bg.toGo > 0 ? `🎂 ${bg.toGo} ${bg.toGo === 1 ? 'day' : 'days'}` : bg.done >= bg.target ? '🎉 Done' : `${bg.unit === 'km' ? k1(bg.done * 1000) : bg.done}`}{bg.toGo <= 0 && bg.done < bg.target ? <i> / {bg.target} {bg.unit}</i> : ''}</b>
            {bg.toGo <= 0 && bg.done < bg.target ? <span className="hello-bar"><i style={{ width: `${Math.min(100, (bg.done / bg.target) * 100)}%` }} /></span>
              : <small>{bg.goal === 'streak' && bg.toGo <= 0 && !bg.alive ? 'Streak broken. Next year!' : bg.what}</small>}
          </div>
        )}
        {show('t_race') && <div className="hello-tile">
          <span>Next race</span>
          {next ? <>
            <b>{days === 0 ? 'Today 🎉' : days === 1 ? 'Tomorrow' : <><Num value={days} /> days</>}</b>
            <small><Link href={`/race/${next.slug}/`}>{next.name}</Link></small>
          </> : <>
            <b>None yet</b>
            <small><Link href="/">Find one</Link></small>
          </>}
        </div>}
      </div>
      {data === null && <p className="hello-line muted">Connect Strava below to see today, your streak and your week here.</p>}
    </section>
  );
}
