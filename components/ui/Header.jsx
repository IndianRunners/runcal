'use client';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { useSession } from '@/components/account/Session';
import { SignInForm, Sheet } from '@/components/account/SignIn';
import Icon from '@/components/ui/Icon';
import { openSearch } from '@/components/ui/Palette';

// They draw nothing until the page is up, so they load after it.
const Pets = dynamic(() => import('@/components/ui/Pets'), { ssr: false, loading: () => <div className="cat" /> });

const NAV = [
  ['/', 'Calendar', 'cal'],
  ['/runs/', 'Runs', 'route'],
  ['/stravawrap2026/', 'Wrap', 'trophy'],
];

// Phones get the same destinations as a bar under the thumb.
export function TabBar() {
  const path = usePathname();
  const on = (href) => (href === '/' ? path === '/' || path.startsWith('/race/') || path === '/races/' || path.startsWith('/state/') || path === '/weekend/' || path.startsWith('/city/') || path.startsWith('/distance/') : path.startsWith(href));
  return (
    <nav className="tabbar" aria-label="Sections">
      {NAV.map(([href, label, icon]) => (
        <Link key={href} href={href} className={on(href) ? 'on' : ''} aria-current={on(href) ? 'page' : undefined}><Icon name={icon} size={22} />{label}</Link>
      ))}
      <Link href="/account/" className={on('/account/') ? 'on' : ''}><Icon name="user" size={22} />You</Link>
    </nav>
  );
}

// Sign in from anywhere: a sheet with the Strava button, so the tap that
// leaves for Strava is a real link (see SignInForm).
function StravaButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn small strava" onClick={() => setOpen(true)}><Icon name="route" /><span>Strava<span className="hide-sm"> sign in</span></span></button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Sign in">
        <SignInForm intro="One tap with Strava. No password." />
      </Sheet>
    </>
  );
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
        <Pets />
        <div className="top-actions">
          <button className="btn small ghost search-btn" onClick={openSearch} aria-label="Search races, cities and distances" title="Search ( / )">
            <Icon name="search" /><span className="hide-sm">Search</span><kbd className="hide-sm">/</kbd>
          </button>
          {enabled && ready && (user
            ? <Link href="/account/" className="btn small icon-left" aria-label="Account"><Icon name="user" /><span className="hide-sm">Account</span></Link>
            : <StravaButton />)}
        </div>
      </div>
    </header>
  );
}
