import Link from 'next/link';
import { absolute, SITE_NAME } from '@/lib/site';

export const metadata = {
  title: 'Terms',
  description: 'The terms for using RunCal.',
  alternates: { canonical: absolute('/terms/') },
  robots: { index: true, follow: true },
};

export default function TermsPage() {
  return (
    <main className="shell">
      <Link href="/" className="back">All races</Link>
      <header className="race-head">
        <h1 className="race-title">Terms</h1>
        <p className="blurb">Plain terms for a plain calendar.</p>
      </header>

      <section className="section">
        <div className="section-head"><h2 className="sec">The dates</h2></div>
        <p className="blurb">
          Every date is checked against the organiser&rsquo;s own page or a race listing on the day
          noted on the calendar. Races move, cancel and sell out. The organiser&rsquo;s page is the
          authority, not this site.
        </p>
      </section>

      <section className="section">
        <div className="section-head"><h2 className="sec">Your account</h2></div>
        <p className="blurb">
          Sign in to mark a race as going. Use your own name or something you are happy for other
          runners to see. Do not use the site to harass anyone, and do not post anything you would not
          say at a start line.
        </p>
      </section>

      <section className="section">
        <div className="section-head"><h2 className="sec">No warranty</h2></div>
        <p className="blurb">
          {SITE_NAME} is provided as it is, free, with no guarantee that it will be available or
          correct. It is not affiliated with any organiser.
        </p>
      </section>

      <footer className="foot">
        <p>{SITE_NAME} is an independent race calendar.</p>
      </footer>
    </main>
  );
}
