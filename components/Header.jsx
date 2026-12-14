'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from './Session';
import { SignInButton } from './SignIn';
import Icon from './Icon';

const NAV = [
  ['/', 'Calendar'],
  ['/deadlines/', 'Deadlines'],
  ['/results/', 'Results'],
];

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
            <Link key={href} href={href} className={path === href ? 'on' : ''}>{label}</Link>
          ))}
        </nav>
        <div className="top-actions">
          <Link href="/submit/" className="btn small"><Icon name="plus" />Add your race</Link>
          {enabled && ready && (user
            ? <Link href="/account/" className="btn small icon-left"><Icon name="user" /><span className="hide-sm">Account</span></Link>
            : <SignInButton className="btn small dark" />)}
        </div>
      </div>
    </header>
  );
}
