'use client';
// The training plan: the runner's own week, day by day, built from their own
// runs and their own goal race, then strength, recovery and nutrition guidance.
//
// Every number on the week comes from the runner: the kilometres from the plan
// the account page already builds out of their last four weeks, the minutes
// from the pace of their recent runs, the days from the days they run. The
// guidance is general, is cited, and says it is not medical advice.
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';
import { useSession } from '@/components/account/Session';
import { SignInForm } from '@/components/account/SignIn';
import { myActivities } from '@/components/account/Goals';
import { goalOf } from '@/components/account/Training';
import { PLANS, PlansOff, setPlans } from '@/components/account/Plans';
import { weekPlan, raceFor, RUN_TYPES } from '@/lib/plan';
import { pace } from '@/lib/runs';
import { byDate, istDay, medDate, shortDate, startOfIST, todayIST } from '@/lib/dates';
import {
  DAY_NAMES, DAY_FULL, layout, replan, dow, recentPace, typicalSession,
  inferDays, inferLongDay, minutesFor, cleanDays, strengthDays, REST, EASY, LONG, RACE,
} from '@/lib/week';

const DAY = 86400000;
const one = (n) => (Math.round(n * 10) / 10).toString();

// A signed-in runner's own plan, or the same page with sample data for the demo.
export default function Week({ races = [], sample = null }) {
  if (sample) {
    return (
      <>
        <Plan acts={sample.acts} conn={sample.conn} ahead={sample.ahead} now={sample.now} sample />
        <Guidance />
      </>
    );
  }
  return <Live races={races} />;
}

function Live({ races }) {
  const { user, ready, enabled, follows, rsvps } = useSession();
  const [data, setData] = useState(undefined); // { conn, acts } | null
  const [now, setNow] = useState(0);

  // The clock, and so the week, is read on the runner's own device, never on the server.
  useEffect(() => setNow(Date.now()), []);

  useEffect(() => {
    if (!supabase || !user) { setData(null); return; }
    let alive = true;
    Promise.all([
      supabase.from('strava_connections').select('revoked, goals, prefs, scope').maybeSingle(),
      myActivities(user.id),
    ]).then(([c, acts]) => {
      if (!alive) return;
      setData({ conn: c.data && !c.data.revoked ? c.data : null, acts: acts || [] });
    }).catch(() => { if (alive) setData(null); });
    return () => { alive = false; };
  }, [user]);

  if (!enabled) return <p className="muted">Accounts are not switched on for this build.</p>;
  if (!ready || !now) return null;
  if (!user) {
    return (
      <>
        <section className="card card-pad" style={{ maxWidth: 460, marginBottom: 16 }}>
          <h2>Your week</h2>
          <p className="muted" style={{ margin: '6px 0 12px' }}>Sign in with Strava and this page builds your week from your own runs and the race you are training for.</p>
          <SignInForm intro="One tap with Strava. No password." />
        </section>
      </>
    );
  }
  if (data === undefined) return null;

  const going = (r) => !!r.editionId && rsvps.has(r.editionId);
  const today = todayIST(now);
  const followed = races.filter((r) => follows.has(r.id) || going(r)).sort((a, b) => byDate(a.date, b.date));
  const coming = followed.filter((r) => r.hasNext && r.date >= today);
  const ahead = [...coming.filter(going), ...coming.filter((r) => !going(r))];

  return (
    <>
      <Plan acts={data?.acts || []} conn={data?.conn} ahead={ahead} now={now} signedIn />
      <Guidance />
    </>
  );
}

// One week, from what the runner has already told the site with their runs.
function Plan({ acts, conn, ahead, now, sample = false, signedIn = false }) {
  const { user, say } = useSession();
  const [prefs, setPrefs] = useState(conn?.prefs || {});
  const [busy, setBusy] = useState(false);
  useEffect(() => setPrefs(conn?.prefs || {}), [conn]);

  const today = dow(now);
  const goal = goalOf(prefs.race_goal);
  const race = goal && !goal.multi ? raceFor(goal, ahead) : null;
  const wp = goal && race ? weekPlan(acts, goal, race, now) : null;
  const phase = wp && !wp.starts ? wp.rows[0].phase : null;

  // Race week is its own week: the race is the long run, on the day it is run.
  const raceDay = race?.date ? dow(Date.parse(`${race.date}T06:00:00+05:30`)) : null;
  const raceWeek = phase === 'race' && raceDay ? raceDay : null;

  // The days the runner runs: the ones they picked, or the pattern their own
  // runs already show. Their last four weeks are a better start than a question.
  const picked = cleanDays(prefs.plan_days);
  const chosen = picked.length ? picked : inferDays(acts, now);
  const pickedLong = Number(prefs.plan_long) || null;
  const longDay = raceWeek
    || (pickedLong && chosen.includes(pickedLong) ? pickedLong : null)
    || inferLongDay(acts, now)
    || (chosen.length ? chosen[chosen.length - 1] : null);
  const runDays = raceWeek ? [...new Set([...chosen, raceWeek])].sort((a, b) => a - b) : chosen;

  const paceS = recentPace(acts, now);
  const usual = typicalSession(acts, now);

  const monday = startOfIST('week', now);
  const dayISO = (d) => todayIST(monday + (d - 1) * DAY);
  const ranOn = (d) => acts.some((a) => RUN_TYPES.includes(a.sport_type) && istDay(a.started_at) === dayISO(d));

  const live = wp && !wp.starts && runDays.length;
  const base = live ? layout({ km: wp.rows[0].km, long: wp.rows[0].long, runDays, longDay }) : null;
  const week = base ? replan(base, { today, done: [1, 2, 3, 4, 5, 6, 7].filter(ranOn), movableLong: !raceWeek }) : null;
  const lifts = week
    ? strengthDays(week.days.filter((x) => x.kind === EASY || x.kind === LONG).map((x) => x.d), week.days.find((x) => x.kind === LONG || x.kind === RACE)?.d)
    : [];

  // One tap saves a schedule change; the week is rebuilt from it at once.
  const savePrefs = async (change) => {
    if (sample || !signedIn || !user) return;
    const next = { ...prefs, ...change };
    for (const [k, v] of Object.entries(change)) if (v == null) delete next[k];
    const before = prefs;
    setPrefs(next);
    const { data, error } = await supabase.from('strava_connections').update({ prefs: next }).eq('user_id', user.id).select('user_id');
    if (error || !data?.length) {
      setPrefs(before);
      say(error ? 'Could not save that. Try again.' : 'Strava is no longer connected. Reload the page.');
    }
  };

  // Off until the runner turns it on: no week, no guidance, just the button.
  if (prefs[PLANS] !== true) {
    return (
      <PlansOff
        busy={busy}
        disabled={!conn}
        note={conn ? null : 'Training plans read your runs, so they need Strava connected. Connect it on your account page.'}
        onEnable={async () => {
          if (sample || !conn) return;
          setBusy(true);
          const next = await setPlans(user, prefs, true, say);
          setBusy(false);
          if (next) setPrefs(next);
        }} />
    );
  }

  return (
    <>
      <WeekCard {...{ week, base, wp, phase, race, goal, raceWeek, today, dayISO, ranOn, lifts, paceS, usual, chosen, pickedLong, longDay, sample, savePrefs }} />
      {week && <MileageCard {...{ wp, phase, race, goal }} />}
    </>
  );
}

// ---------------------------------------------------------------- the week

function WeekCard({ week, base, wp, phase, race, goal, raceWeek, today, dayISO, ranOn, lifts, paceS, usual, chosen, longDay, sample, savePrefs }) {
  const longName = week ? DAY_FULL[(week.days.find((x) => x.kind === LONG || x.kind === RACE)?.d || 1) - 1] : null;
  const grew = week ? week.days.filter((x) => x.km > x.was + 0.001) : [];
  const label = (day) => (day.skipped ? 'skipped'
    : day.kind === RACE ? 'Race'
      : day.kind === LONG ? (day.moved ? 'Long run, moved' : 'Long run')
        : day.kind === EASY ? 'Easy' : 'Rest');

  return (
    <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="week-title">
      <h2 id="week-title">{raceWeek ? 'Race week' : 'Your week'}</h2>
      {week && (
        <p className="muted" style={{ margin: '2px 0 10px' }}>
          {goal.label} to <Link href={`/race/${race.slug}/`} style={{ textDecoration: 'underline' }}>{race.name}</Link>, {medDate(race.date)}.
        </p>
      )}

      {!week && (
        <p className="muted" style={{ margin: '6px 0 0' }}>
          {goal?.multi
            ? 'A triathlon or duathlon build is on its race page, phase by phase. This page is for running races.'
            : goal && !race
              ? <>Tap I&rsquo;m going on a race of your goal distance and your week to it is built here. <Link href="/" style={{ textDecoration: 'underline' }}>Find one</Link></>
              : wp?.starts
                ? <>Your plan to {race.name} starts in {wp.starts} {wp.starts === 1 ? 'week' : 'weeks'}. Till then, steady weeks at the kilometres you already run.</>
                : !goal
                  ? <>Pick a race goal on <Link href="/account/" style={{ textDecoration: 'underline' }}>your account page</Link> and your week to it is built here.</>
                  : <>No runs in the last four weeks to build a week from. Log a few runs on Strava and this fills in.</>}
        </p>
      )}

      {week && (
        <>
          <dl className="road-facts" style={{ margin: '4px 0 14px' }}>
            <div><dt>To race day</dt><dd>{wp.weeks} {wp.weeks === 1 ? 'week' : 'weeks'}</dd></div>
            <div><dt>Week</dt><dd>{Math.abs(week.plannedKm - week.weekKm) > 0.05 ? <>{one(week.plannedKm)} <i>of {one(week.weekKm)}</i></> : <>{one(week.plannedKm)} km</>}</dd></div>
            <div><dt>Long run</dt><dd>{one(week.longKm)} km</dd></div>
            <div><dt>Phase</dt><dd style={{ textTransform: 'capitalize' }}>{phase}</dd></div>
          </dl>

          <div role="list" aria-label={`Your week: ${one(week.plannedKm)} kilometres`} style={{ display: 'flex', gap: 4, marginBottom: 12 }}>
            {week.days.map((day) => {
              const min = day.km > 0 ? minutesFor(day.km, paceS) : null;
              const off = day.kind === REST && !day.skipped;
              return (
                <div key={day.d} role="listitem"
                  title={`${day.full}: ${label(day)}${day.km ? `, ${one(day.km)} km` : ''}${min ? `, about ${min} min` : ''}`}
                  style={{
                    flex: '1 1 0', minWidth: 0, padding: '8px 3px', borderRadius: 'var(--radius-sm)', textAlign: 'center',
                    background: off ? 'transparent' : 'var(--sunk)',
                    border: `1px solid ${day.d === today ? 'var(--accent)' : 'transparent'}`,
                    opacity: off ? 0.5 : 1,
                  }}>
                  <span style={{ display: 'block', fontSize: 10.5, letterSpacing: '.04em', textTransform: 'uppercase', color: 'var(--muted)' }}>{day.name}</span>
                  <span style={{ display: 'block', fontSize: 10, color: 'var(--muted)' }}>{shortDate(dayISO(day.d)).replace(/ \d{4}$/, '')}</span>
                  <b style={{
                    display: 'block', fontSize: 14, fontWeight: 650, fontVariantNumeric: 'tabular-nums',
                    color: day.skipped ? 'var(--warn)' : day.kind === RACE ? 'var(--accent-ink)' : 'var(--ink)',
                    textDecoration: day.skipped ? 'line-through' : 'none',
                  }}>{day.km || day.skipped ? one(day.km || day.was) : '—'}</b>
                  <span style={{ display: 'block', fontSize: 10, color: 'var(--muted)', minHeight: 14 }}>
                    {day.skipped ? 'skipped' : min ? `${min} min` : ''}
                  </span>
                  <span style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 3, minHeight: 15, fontSize: 11, color: 'var(--muted)' }}>
                    {lifts.includes(day.d) && !day.skipped ? <i aria-label="Strength, 20 to 30 min" title="Strength, 20 to 30 min" style={{ width: 5, height: 5, borderRadius: '50%', background: 'var(--accent)' }} /> : null}
                    {ranOn(day.d) && !day.skipped ? <span title="A run is on Strava">✓</span> : null}
                  </span>
                </div>
              );
            })}
          </div>

          <p className="road-note muted" style={{ margin: '0 0 8px' }}>
            <span style={{ display: 'inline-block', width: 5, height: 5, borderRadius: '50%', background: 'var(--accent)', verticalAlign: 'middle', marginRight: 4 }} />
            strength, 20 to 30 min &nbsp;·&nbsp; ✓ run on Strava &nbsp;·&nbsp; the day in orange is today
          </p>

          <div className="road-note" style={{ marginBottom: 8 }}>
            {week.skipped.length === 0 && (
              <p>{one(week.longKm)} km long on {longName}; the rest of the week spread over the days you run, the day before the long run shorter than the others.</p>
            )}
            {week.skipped.map((s) => (
              <p key={s.d} style={{ margin: '0 0 4px' }}>
                <b>{DAY_FULL[s.d - 1]} was skipped</b> ({one(s.km)} km{s.kind === LONG ? ', the long run' : ''}).{' '}
                {s.kind === LONG && s.to
                  ? `The long run moves to ${DAY_FULL[s.to - 1]}, and the easy run it replaces is dropped.`
                  : s.kind === LONG
                    ? 'There is no day left to move it to, so it is dropped rather than run late.'
                    : ''}
              </p>
            ))}
            {week.skipped.length > 0 && grew.length > 0 && (
              <p style={{ margin: '0 0 4px' }}>
                A quarter more at most on each day still ahead: {grew.map((x) => `${DAY_FULL[x.d - 1]} takes ${one(x.km - x.was)} km more`).join(', ')}.
              </p>
            )}
            {week.skipped.length > 0 && (
              <p style={{ margin: 0 }}>
                {week.droppedKm > 0
                  ? `${one(week.droppedKm)} km is dropped rather than made up in one run, so the week lands at ${one(week.plannedKm)} km.`
                  : `All of it fitted into the days you have left: the week still lands at ${one(week.plannedKm)} km.`}
              </p>
            )}
          </div>

          {base && base.unplacedKm > 0 && (
            <p className="road-note" style={{ color: 'var(--warn)', marginBottom: 8 }}>
              {one(base.unplacedKm)} km of this week has no day to go in. Add a day you can run, or take the week at {one(week.plannedKm)} km.
            </p>
          )}

          <p className="road-note muted" style={{ marginBottom: 14 }}>
            {paceS
              ? `Minutes are at the pace of your own recent runs, ${pace(paceS)} /km${usual ? `; your usual session is about ${usual} min` : ''}. Easy days are slower than that, so give them a little more.`
              : 'No recent runs to read a pace from, so the week is in kilometres only.'}
            {' '}It is rebuilt every Monday and after a skipped day. A guide, not a coach.
          </p>

          {!raceWeek && (
            <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12, display: 'grid', gap: 10 }}>
              <div>
                <span style={{ fontSize: 11, letterSpacing: '.04em', textTransform: 'uppercase', color: 'var(--muted)' }}>Days you can run</span>
                <div className="chips" role="group" aria-label="Days you can run" style={{ marginTop: 5 }}>
                  {DAY_NAMES.map((name, i) => {
                    const d = i + 1;
                    const on = chosen.includes(d);
                    return (
                      <button key={name} type="button" aria-pressed={on} className={on ? 'on' : ''} disabled={sample}
                        onClick={() => savePrefs({ plan_days: on ? chosen.filter((x) => x !== d) : [...chosen, d].sort((a, b) => a - b) })}>{name}</button>
                    );
                  })}
                </div>
              </div>
              {chosen.length > 0 && (
                <div>
                  <span style={{ fontSize: 11, letterSpacing: '.04em', textTransform: 'uppercase', color: 'var(--muted)' }}>Long run day</span>
                  <div className="chips" role="radiogroup" aria-label="Long run day" style={{ marginTop: 5 }}>
                    {chosen.map((d) => (
                      <button key={d} type="button" role="radio" aria-checked={d === longDay} className={d === longDay ? 'on' : ''} disabled={sample}
                        onClick={() => savePrefs({ plan_long: d })}>{DAY_NAMES[d - 1]}</button>
                    ))}
                  </div>
                </div>
              )}
              <p className="road-note muted" style={{ margin: 0 }}>
                These start from where your own runs already fall. Change them and the week is rebuilt around the days you actually have.
                {' '}One rest day stays in: it is part of the plan.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}

// ------------------------------------------------------------- the mileage

function MileageCard({ wp, phase, race, goal }) {
  const top = Math.max(...wp.rows.map((r) => r.km));
  return (
    <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="mile-title">
      <h2 id="mile-title">How the week keeps your mileage</h2>
      <p style={{ margin: '4px 0 12px' }}>
        This week asks {one(wp.rows[0].km)} km, built from your own last four weeks ({Math.round(wp.base)} km a week):
        at most 10% more a week, every fourth week lighter, then a taper into the race.
      </p>
      <div className="road-bars plan-bars" role="img" aria-label={`Run kilometres each week for ${wp.rows.length} weeks to race day`}>
        {wp.rows.map((r, i) => (
          <span key={i} className="road-bar" data-phase={r.phase} data-now={i === 0 || undefined} title={`Week ${i + 1}: ${r.km} km, long run ${r.long} km (${r.phase})`}>
            <span className="stack" style={{ height: `${Math.max(4, (r.km / top) * 100)}%` }}><i style={{ height: '100%' }} /></span>
          </span>
        ))}
      </div>
      <p className="road-note muted" style={{ marginTop: 10 }}>
        {wp.rows.length === 1 ? 'Race week.' : `${wp.rows.length} weeks to go, this one a ${phase} week.`} The same curve your race goal shows on your
        {' '}<Link href="/account/" style={{ textDecoration: 'underline' }}>account page</Link>, laid out on the days you run.
      </p>
    </section>
  );
}

// ------------------------------------------------------------- the guidance

function Guidance() {
  return (
    <>
      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="strength-title">
        <h2 id="strength-title">Strength</h2>
        <p style={{ margin: '4px 0 10px' }}>
          Two short sessions a week. Adults are asked for strengthening work on at least two days a week, and for a runner it is the
          one addition with good evidence behind it: across 25 randomised trials, strength training cut sports injuries to less than a third.
        </p>
        <ul style={{ margin: '0 0 10px', paddingLeft: 18, display: 'grid', gap: 5 }}>
          <li>20 to 30 minutes, on a day you do not run or after an easy run. Not the day before your long run or a race.</li>
          <li>One movement each: a squat, a hip hinge (deadlift or bridge), a push (press-up), a pull (row), a calf raise, a plank.</li>
          <li>Two or three sets of 8 to 12, stopping two or three short of failure. Start lighter than feels right; add a little when the last set is easy.</li>
          <li>Light and consistent beats heavy and occasional. Sharp pain is not a training effect: stop, and get it looked at.</li>
        </ul>
        <p className="road-note muted" style={{ margin: 0 }}>
          Your week puts them on the two days furthest from your long run, marked with a dot.
          {' '}Sources: <Source href="https://www.nhs.uk/live-well/exercise/physical-activity-guidelines-for-adults-aged-19-to-64/">NHS activity guidelines</Source>,
          {' '}<Source href="https://bjsm.bmj.com/content/48/11/871">Lauersen et al., BJSM 2014</Source>.
        </p>
      </section>

      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="recovery-title">
        <h2 id="recovery-title">Recovery</h2>
        <ul style={{ margin: '4px 0 10px', paddingLeft: 18, display: 'grid', gap: 6 }}>
          <li><b>Sleep first.</b> Seven or more hours a night is the sleep-medicine consensus for adults, and it is the biggest recovery lever a runner has.</li>
          <li><b>One day off.</b> The week never fills all seven days. That day is part of the plan, not a gap in it.</li>
          <li><b>Easy means easy.</b> If every run feels hard, the pace is the problem, not the kilometres.</li>
          <li><b>The day after the long run</b> is short and slow, or off.</li>
          <li><b>The taper is the plan.</b> In the last two or three weeks the kilometres drop by a quarter or more. That is not a lost week.</li>
          <li><b>A niggle that lasts more than a few days</b>, or pain when you walk, is a reason to stop running and see a doctor or physiotherapist rather than train through it.</li>
        </ul>
        <p className="road-note muted" style={{ margin: 0 }}>
          Sources: <Source href="https://pubmed.ncbi.nlm.nih.gov/26039963/">AASM and Sleep Research Society, 2015</Source>,
          {' '}<Source href="https://www.nhs.uk/conditions/knee-pain/">NHS on knee pain</Source>.
        </p>
      </section>

      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="food-title">
        <h2 id="food-title">Nutrition</h2>
        <ul style={{ margin: '4px 0 10px', paddingLeft: 18, display: 'grid', gap: 6 }}>
          <li><b>Eat enough, from food.</b> The position statement starts with enough energy and carbohydrate from real meals, and treats supplements as the last resort rather than the first.</li>
          <li><b>Carbohydrate is the fuel for running.</b> Normal meals around your runs, something with carbohydrate before a long run and within a couple of hours after it.</li>
          <li><b>Water with meals and around runs.</b> On a long run in the Indian heat, carry water rather than plan to find it.</li>
          <li><b>Race week is not the week to change what you eat.</b> Same food, a little more of it, and nothing new on race morning.</li>
          <li><b>No calorie targets, no meal plans, no supplements here.</b> Those need your own numbers and a registered dietitian.</li>
        </ul>
        <p className="road-note muted" style={{ margin: 0 }}>
          Source: <Source href="https://pubmed.ncbi.nlm.nih.gov/26891166/">Nutrition and Athletic Performance, the joint position statement of the Academy of Nutrition and Dietetics, Dietitians of Canada and the American College of Sports Medicine</Source>.
        </p>
      </section>

      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="not-title">
        <h2 id="not-title">What this is, and is not</h2>
        <p style={{ margin: '4px 0 10px' }}>
          General guidance for healthy adult runners, built on the sources below. It is not medical advice, it does not diagnose anything,
          and it knows nothing about your injuries, medication or health history. If you are pregnant, coming back from injury, managing a
          condition, or you have pain that does not settle, talk to a doctor or physiotherapist before you follow it.
        </p>
        <ul className="road-note muted" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4 }}>
          <li><Source href="https://www.who.int/news-room/fact-sheets/detail/physical-activity">WHO, physical activity fact sheet</Source>: at least 150 minutes of moderate activity a week for adults, and muscle strengthening for everyone.</li>
          <li><Source href="https://www.nhs.uk/live-well/exercise/physical-activity-guidelines-for-adults-aged-19-to-64/">NHS, physical activity guidelines for adults</Source>: strengthening all the major muscle groups on at least two days a week.</li>
          <li><Source href="https://pubmed.ncbi.nlm.nih.gov/26039963/">AASM and Sleep Research Society</Source>: seven or more hours of sleep a night for adults.</li>
          <li><Source href="https://pubmed.ncbi.nlm.nih.gov/26891166/">ACSM, the Academy of Nutrition and Dietetics and Dietitians of Canada</Source>: nutrition and athletic performance.</li>
          <li><Source href="https://bjsm.bmj.com/content/48/11/871">Lauersen, Bertelsen and Andersen, BJSM 2014</Source>: strength training and sports injuries.</li>
        </ul>
        <p className="road-note muted" style={{ margin: '10px 0 0' }}>
          Your kilometres and your paces are your own, from Strava. Where you have no runs, this page shows no numbers rather than made-up ones.
        </p>
      </section>
    </>
  );
}

function Source({ href, children }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" style={{ textDecoration: 'underline' }}>{children}</a>;
}
