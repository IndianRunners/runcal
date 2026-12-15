'use client';
import Link from 'next/link';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { startStrava } from '@/components/runs/Strava';
import { useSession } from '@/components/account/Session';
import { SignInButton } from '@/components/account/SignIn';
import Icon from '@/components/ui/Icon';
import { openSearch } from '@/components/ui/Palette';

const NAV = [
  ['/', 'Calendar', 'cal'],
  ['/runs/', 'Runs', 'route'],
  ['/guide/', 'Guide', 'badge'],
];

// Phones get the same destinations as a bar under the thumb.
export function TabBar() {
  const path = usePathname();
  const { user } = useSession();
  const on = (href) => (href === '/' ? path === '/' || path.startsWith('/race/') || path.startsWith('/city/') || path.startsWith('/distance/') : path.startsWith(href));
  return (
    <nav className="tabbar" aria-label="Sections">
      {NAV.map(([href, label, icon]) => (
        <Link key={href} href={href} className={on(href) ? 'on' : ''} aria-current={on(href) ? 'page' : undefined}><Icon name={icon} size={22} />{label}</Link>
      ))}
      <Link href="/account/" className={on('/account/') ? 'on' : ''}><Icon name="user" size={22} />{user ? 'You' : 'Sign in'}</Link>
    </nav>
  );
}

// One tap to Strava and back, signed in. Phones go through the Strava app.
function StravaButton() {
  const { say } = useSession();
  const [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    try {
      const r = await startStrava('signup');
      window.location.href = r.url;
    } catch (e) { say(e.message || 'Could not reach Strava.'); setBusy(false); }
  };
  return <button className="btn small strava" onClick={go} disabled={busy}><Icon name="route" /><span>{busy ? 'Opening…' : <>Strava<span className="hide-sm"> sign in</span></>}</span></button>;
}

export default function Header() {
  const path = usePathname();
  const { user, enabled, ready } = useSession();
  return (
    <header className="top">
      <div className="top-in">
        <Link href="/" className="brand" aria-label="RunCal home">
          <span className="brand-mark" aria-hidden="true" />RunCal
        </Link>
        <nav className="nav" aria-label="Main">
          {NAV.map(([href, label]) => (
            <Link key={href} href={href} className={(href === '/' ? path === '/' : path.startsWith(href)) ? 'on' : ''}>{label}</Link>
          ))}
        </nav>
        <div className="top-actions">
          <button className="btn small ghost search-btn" onClick={openSearch} aria-label="Search races, cities and distances" title="Search ( / )">
            <Icon name="search" /><span className="hide-sm">Search</span><kbd className="hide-sm">/</kbd>
          </button>
          {enabled && ready && (user
            ? <Link href="/account/" className="btn small icon-left"><Icon name="user" /><span className="hide-sm">Account</span></Link>
            : <><StravaButton /><SignInButton className="btn small dark" /></>)}
        </div>
      </div>
    </header>
  );
}
