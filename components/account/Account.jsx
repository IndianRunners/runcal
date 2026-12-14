'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { byDate, medDate, regState } from '@/lib/dates';
import { useSession } from '@/components/account/Session';
import { useToday } from '@/components/calendar/RegBadge';
import { EmailForm } from '@/components/account/SignIn';
import FollowButton from '@/components/calendar/FollowButton';

export default function Account({ races, buildDay }) {
  const { user, ready, follows, profile, saveProfile, signOut, deleteAccount, say, enabled } = useSession();
  const today = useToday(buildDay);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [pub, setPub] = useState(false);
  useEffect(() => { setName(profile?.display_name || ''); setCity(profile?.city || ''); setPub(profile?.visibility === 'public'); }, [profile]);

  if (!enabled) return <p className="muted">Accounts are not switched on for this build.</p>;
  if (!ready) return null;
  if (!user) {
    return (
      <section className="card card-pad" style={{ maxWidth: 440 }}>
        <h2>Sign in</h2>
        <EmailForm intro="No password needed." />
      </section>
    );
  }

  const followed = races.filter((r) => follows.has(r.id)).sort((a, b) => byDate(a.registration_closes || a.date, b.registration_closes || b.date));

  return (
    <>
      <header className="page-head">
        <h1>Your races</h1>
        <p>Signed in as {user.email}. We email this address before entries close for every race you follow.</p>
      </header>
      <section className="card" style={{ marginBottom: 16 }}>
        <table className="tbl dl-table">
          <thead><tr><th>Race</th><th>Registration</th><th>Race day</th><th className="act"></th></tr></thead>
          <tbody>
            {followed.length === 0 && <tr><td colSpan={4} className="muted">You are not following any race yet. Tap the bell on a race to get its deadlines by email.</td></tr>}
            {followed.map((r) => {
              const s = r.hasNext ? regState(r, today) : { label: null };
              return (
                <tr key={r.id}>
                  <td><Link href={`/race/${r.slug}/`}>{r.name}</Link><small>{r.city}</small></td>
                  <td>{s.label ? <span className={`reg reg-${s.kind}`}>{s.label}</span> : <span className="muted">Not published</span>}</td>
                  <td>{r.hasNext ? medDate(r.date) : <span className="muted">Not announced</span>}</td>
                  <td className="act"><FollowButton compact raceId={r.id} name={r.name} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <form className="card card-pad form" onSubmit={async (e) => {
        e.preventDefault();
        const { error } = await saveProfile({ display_name: name.trim(), city: city.trim(), visibility: pub ? 'public' : 'private' });
        say(error ? 'Name and city need 2 to 40 characters.' : 'Saved.');
      }}>
        <h2>Profile</h2>
        <div className="form-grid">
          <label className="field"><span>Name</span><input required minLength={2} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></label>
          <label className="field"><span>City <small>counted on races you go to</small></span><input required minLength={2} maxLength={40} value={city} onChange={(e) => setCity(e.target.value)} /></label>
        </div>
        <label className="check"><input type="checkbox" checked={pub} onChange={(e) => setPub(e.target.checked)} /><span>Public profile. When off, only you can read your name and city.</span></label>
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
