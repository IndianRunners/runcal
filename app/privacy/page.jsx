import Link from 'next/link';
import { absolute, SITE_NAME } from '@/lib/site';

export const metadata = {
  title: 'Privacy',
  description: 'What RunCal stores, why, and how to have it removed.',
  alternates: { canonical: absolute('/privacy/') },
  robots: { index: true, follow: true },
};

export default function PrivacyPage() {
  return (
    <main className="shell">
      <Link href="/" className="back">All races</Link>
      <header className="race-head">
        <h1 className="race-title">Privacy</h1>
        <p className="blurb">
          {SITE_NAME} is a race calendar. It asks for as little as it can and keeps it in one place.
        </p>
      </header>

      <section className="section">
        <div className="section-head"><h2 className="sec">What is stored</h2></div>
        <dl className="detail-grid">
          <div className="detail">
            <dt>If you only browse</dt>
            <dd>Nothing reaches a server. Your chosen city stays in this browser.</dd>
          </div>
          <div className="detail">
            <dt>If you sign in</dt>
            <dd>
              Your email address, and the name and picture your sign-in provider shares, are held by
              our authentication provider to keep you signed in.
            </dd>
          </div>
          <div className="detail">
            <dt>If you mark a race</dt>
            <dd>
              We store the race, your display name and your city, so other runners can see who is
              going. Nothing else.
            </dd>
          </div>
          <div className="detail">
            <dt>What we do not do</dt>
            <dd>
              No advertising, no analytics profiles, no selling data, no sharing with anyone beyond the
              providers that run the site and the database.
            </dd>
          </div>
        </dl>
      </section>

      <section className="section">
        <div className="section-head"><h2 className="sec">Removal</h2></div>
        <p className="blurb">
          Signing out stops new data. To have your profile and your going marks deleted, write to the
          address on the organiser contact for this site and they will be removed.
        </p>
      </section>

      <footer className="foot">
        <p>{SITE_NAME} is an independent race calendar. Dates belong to the organisers.</p>
      </footer>
    </main>
  );
}
