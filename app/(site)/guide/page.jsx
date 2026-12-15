import Link from 'next/link';
import { ld } from '@/lib/seo';
import { RUN_CITIES } from '@/lib/runs';

export const metadata = {
  title: 'How RunCal works: find a race, go together, host a run',
  description: 'A short guide to RunCal: find a race, say you are going, get a reminder before entries close, join or host a group run, host a race-week shakeout, and share your season as one link.',
  alternates: { canonical: '/guide/' },
};

const STEPS = [
  ['Find your race', 'The calendar opens on India’s flagship races. Tap “In your city”, pick your state and then your city, and you see every race there. Search finds any race, city or distance.',
    [['/', 'Open the calendar']]],
  ['Say “I’m going”', 'Open a race and tap I’m going. You see how many runners are going and which cities they come from. Only your city is counted; your name is never shown next to a race.', []],
  ['Never miss entries closing', 'Tap the bell on a race to follow it. We email you before registration closes. Add the race to your phone calendar from its page.', []],
  ['Join a run', `Runs lists open group runs in ${RUN_CITIES.join(', ')}. Tap one to see the time and meeting point, then Join this run. It lands in your calendar.`,
    [['/runs/', 'See open runs']]],
  ['Host a run', 'Tap Host a run, pick a kind of run, a day, a time and a meeting point, and paste a Google Maps link if you have one. Then send the ready-made invite on WhatsApp.',
    [['/runs/?new=1', 'Host a run']]],
  ['Shakeout runs in race week', 'Two weeks before a flagship race, its page opens for shakeout runs: short, easy group runs before race day. Host one or join one. Not running? Join as a volunteer for water, photos or pacing.',
    [['/shakeout-runs/', 'About shakeout runs']]],
  ['Your page, one link', 'On your account, pick a page name. Your races and open runs live at one link you can put in your bio or send to friends.',
    [['/account/', 'Set up your page']]],
  ['Sign in your way', 'Use Strava, Google or an email link. No password. With Strava connected, the runs you actually ran show up for you to tick off against your races.', []],
];

export default function Guide() {
  return (
    <main className="page page-narrow">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld({
        '@context': 'https://schema.org', '@type': 'HowTo', name: 'How to use RunCal',
        step: STEPS.map(([name, text], i) => ({ '@type': 'HowToStep', position: i + 1, name, text })),
      })} />
      <header className="page-head">
        <h1>How RunCal works</h1>
        <p>See who’s running, and go together. Eight things you can do, in the order most runners do them.</p>
      </header>
      <div className="guide">
        {STEPS.map(([title, text, links]) => (
          <section className="card" key={title}>
            <h2>{title}</h2>
            <p>{text}</p>
            {links.length > 0 && <div className="btn-row">{links.map(([href, label]) => <Link key={href} className="btn small" href={href}>{label}</Link>)}</div>}
          </section>
        ))}
      </div>
      <p className="src" style={{ marginTop: 16 }}>Organising a race? <Link href="/submit/">Add or claim it</Link>. Something not working? Write to <a href="mailto:hello@aakashkamdi.com">hello@aakashkamdi.com</a>.</p>
    </main>
  );
}
