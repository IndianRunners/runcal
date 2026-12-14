import Link from 'next/link';
import Header from '@/components/Header';

export default function SiteLayout({ children }) {
  return (
    <>
      <Header />
      {children}
      <footer className="foot">
        <span>RunCal</span>
        <Link href="/deadlines/">Deadlines</Link>
        <Link href="/results/">Results</Link>
        <Link href="/submit/">For organisers</Link>
        <Link href="/embed/">Embed the calendar</Link>
        <a href="/calendar.ics">Subscribe (.ics)</a>
        <Link href="/privacy/">Privacy</Link>
        <Link href="/terms/">Terms</Link>
        <a href="https://github.com/IndianRunners/runcal">Source</a>
        {/* Crawler trap: invisible, nofollow, and disallowed in robots.txt. */}
        <a href="/trap/" rel="nofollow" className="hp" tabIndex={-1} aria-hidden="true">Archive index</a>
      </footer>
    </>
  );
}
