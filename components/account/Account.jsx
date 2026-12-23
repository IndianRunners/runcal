'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { byDate, medDate, regState } from '@/lib/dates';
import { useSession } from '@/components/account/Session';
import { useToday } from '@/components/calendar/RegBadge';
import { SignInForm } from '@/components/account/SignIn';
import FollowButton from '@/components/calendar/FollowButton';
import { ConnectStrava } from '@/components/runs/Strava';
import ConnectCoros from '@/components/runs/Coros';
import ConnectGarmin from '@/components/runs/Garmin';
import Goals from '@/components/account/Goals';
import Hello from '@/components/account/Hello';
import { DASH_KEY, dashOn } from '@/lib/dash';
import Recap from '@/components/account/Recap';
import Birthday from '@/components/account/Birthday';
import PlansCard from '@/components/account/Plans';
import Heatmap from '@/components/account/Heatmap';
import RaceWeek from '@/components/account/RaceWeek';
import WhatsNew from '@/components/account/WhatsNew';

const TILES = [['t_today', 'Today'], ['t_streak', 'Streak'], ['t_week', 'This week'], ['t_year', 'Year so far'], ['t_race', 'Next race']];
const DASH = [['race_week', 'Race week'], ['heatmap', 'Heatmap'], ['goals', 'Goals'], ['plans', 'Plans'], ['recap', 'Recap'], ['birthday', 'Birthday']];
const GUESTS = [['zed', 'Zed, a cyborg'], ['mitthu', 'Mitthu, a bird']];

export default function Account({ races, buildDay }) {
  const { user, noMail, ready, follows, rsvps, profile, saveProfile, signOut, deleteAccount, say, enabled } = useSession();
  const today = useToday(buildDay);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [pub, setPub] = useState(false);
  const [handle, setHandle] = useState('');
  const [insta, setInsta] = useState('');
  const [showMe, setShowMe] = useState(false);
  const [dash, setDash] = useState({});
  useEffect(() => { try { setDash(JSON.parse(localStorage.getItem(DASH_KEY) || '{}') || {}); } catch {} }, []);
  const flipDash = (k, v) => { const d = { ...dash, [k]: v }; setDash(d); try { localStorage.setItem(DASH_KEY, JSON.stringify(d)); window.dispatchEvent(new Event(DASH_KEY)); } catch {} };
  useEffect(() => {
    setName(profile?.display_name || ''); setCity(profile?.city || ''); setPub(profile?.visibility === 'public'); setHandle(profile?.handle || '');
    setInsta(profile?.instagram || ''); setShowMe(profile?.show_me === true);
  }, [profile]);

  if (!enabled) return <p className="muted">Accounts are not switched on for this build.</p>;
  if (!ready) return null;
  if (!user) {
    return (
      <section className="card card-pad" style={{ maxWidth: 440 }}>
        <h2>Sign in</h2>
        <SignInForm intro="One tap with Strava. No password." />
      </section>
    );
  }

  // Every race the runner has a stake in: the ones they said they are going to,
  // and the ones whose deadlines they asked to be reminded of.
  const going = (r) => !!r.editionId && rsvps.has(r.editionId);
  const followed = races.filter((r) => follows.has(r.id) || going(r)).sort((a, b) => byDate(a.date, b.date));

  // Races still to come: the ones he is going to first, then the ones he follows, each by date.
  const coming = followed.filter((r) => r.hasNext && r.date >= today);
  const ahead = [...coming.filter(going), ...coming.filter((r) => !going(r))];

  return (
    <>
      <Hello ahead={ahead} dash={dash} />
      <WhatsNew />
      {dashOn(dash, 'race_week') && <RaceWeek going={coming.filter(going)} today={today} buildDay={buildDay} />}
      <header className="page-head">
        <h2>Your races</h2>
        <p className="muted">{noMail ? 'Going to or following. Bell on keeps a race here.' : 'Going to or following. Bell on, and we email you before entries close.'}</p>
      </header>
      <section className="card" style={{ marginBottom: 16 }}>
        <table className="tbl dl-table my-races">
          <thead><tr><th>Race</th><th>Registration</th><th>Race day</th><th className="act"></th></tr></thead>
          <tbody>
            {followed.length === 0 && <tr><td colSpan={4} className="muted">No races yet. On a race, tap I’m going, or the bell to {noMail ? 'keep it on this list' : 'get its deadlines by email'}. <Link href="/" style={{ textDecoration: 'underline' }}>Open the calendar</Link></td></tr>}
            {followed.map((r) => {
              const s = r.hasNext ? regState(r, today) : { label: null };
              return (
                <tr key={r.id}>
                  <td><Link href={`/race/${r.slug}/`}>{r.name}</Link><small>{r.city}{going(r) && <> · <span className="going-n">Going{rsvps.get(r.editionId) ? ` ${rsvps.get(r.editionId)}` : ''}</span></>}</small></td>
                  <td>{s.label ? <span className={`reg reg-${s.kind}`}>{s.label}</span> : <span className="muted">Not published</span>}</td>
                  <td>{r.hasNext ? medDate(r.date) : <span className="muted">Date not announced</span>}</td>
                  <td className="act"><FollowButton compact raceId={r.id} name={r.name} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <ConnectCoros />
      <ConnectGarmin />

      <section id="strava" className="card card-pad" style={{ marginBottom: 16 }}>
        <h2>Strava</h2>
        <p className="muted" style={{ margin: '4px 0 10px' }}>Your runs, next to your races. <a href="/guide/#strava">What it adds</a></p>
        <ConnectStrava />
      </section>

      {dashOn(dash, 'heatmap') && <Heatmap />}
      {dashOn(dash, 'goals') && <Goals ahead={ahead} />}
      {dashOn(dash, 'plans') && <PlansCard />}
      {dashOn(dash, 'recap') && <Recap />}
      {dashOn(dash, 'birthday') && <Birthday />}

      <details id="dash" className="more-opts dash-opts">
        <summary>Customize this page</summary>
        {[['Tiles', TILES], ['Cards', DASH], ['More pets', GUESTS]].map(([h, list]) => (
          <div key={h} className="dash-row">
            <span className="muted small">{h}</span>
            {list.map(([k, label]) => (
              <label key={k} className="check"><input type="checkbox" checked={dashOn(dash, k)} onChange={(e) => flipDash(k, e.target.checked)} /><span>{label}</span></label>
            ))}
          </div>
        ))}
      </details>

      <form className="card card-pad form" onSubmit={async (e) => {
        e.preventDefault();
        const { error } = await saveProfile({ display_name: name.trim(), city: city.trim(), visibility: pub ? 'public' : 'private', handle: handle || null, instagram: insta || null, show_me: showMe });
        say(!error ? 'Saved.' : error.code === '23505' ? `@${handle} is taken. Try another.` : /handle/.test(error.message) ? 'A page name is 3 to 20 letters, digits or underscores.'
          : /host_keeps_instagram/.test(error.message) ? 'You host an open run, so your Instagram stays. Make the run private or cancel it first.'
          : /instagram/.test(error.message) ? 'An Instagram name is up to 30 letters, digits, dots or underscores.' : 'Name and city need 2 to 40 characters.');
      }}>
        <h2>Profile</h2>
        <div className="form-grid">
          <label className="field"><span>Name</span><input required minLength={2} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field"><span>City <small>counted on races you go to</small></span><input required minLength={2} maxLength={40} value={city} onChange={(e) => setCity(e.target.value)} /></label>
        </div>
        <label className="field">
          <span>Your page <small>optional. Shows your name, city, the races you are going to and your open runs. Leave empty to have no page.</small></span>
          <span className="handle-in"><i>runcal.link/@</i><input maxLength={20} pattern="[a-z0-9_]{3,20}" placeholder="yourname" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={handle} onChange={(e) => {
              const v = e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '');
              // A page is public by nature: choosing one turns the profile public, shown before Save.
              if (v && !handle) setPub(true);
              setHandle(v);
            }} /></span>
        </label>
        {profile?.handle && (
          <div className="btn-row">
            <Link className="btn" href={`/runner/?h=${profile.handle}`}>Open my page</Link>
            <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(`My running calendar\nhttps://runcal.link/@${profile.handle}`)}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
          </div>
        )}
        <label className="field">
          <span>Instagram <small>shown next to your name to people going where you go. Needed to host an open run.</small></span>
          <span className="handle-in"><i>@</i><input maxLength={30} placeholder="yourhandle" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            value={insta} onChange={(e) => setInsta(e.target.value.toLowerCase().replace(/^@/, '').replace(/[^a-z0-9._]/g, ''))} /></span>
        </label>
        <label className="check"><input type="checkbox" checked={showMe} onChange={(e) => setShowMe(e.target.checked)} /><span>Show me to others going. Off unless you tick it. People going to the same race or run then see your name, Strava and Instagram.</span></label>
        <label className="check"><input type="checkbox" checked={pub} onChange={(e) => setPub(e.target.checked)} /><span>Public profile. When off, your name and city are not public{handle ? ' and your page is hidden' : ''}. People going where you go see you only if you tick Show me.</span></label>
        <div className="btn-row">
          <button className="btn primary">Save</button>
          <button type="button" className="btn" onClick={signOut}>Sign out</button>
          <button type="button" className="btn ghost danger" onClick={async () => {
            if (!window.confirm('Delete your account, profile, follows and RSVPs? This cannot be undone.')) return;
            const { error } = await deleteAccount();
            if (error) say('Could not delete. Try again.');
          }}>Delete account</button>
        </div>
      </form>
    </>
  );
}
