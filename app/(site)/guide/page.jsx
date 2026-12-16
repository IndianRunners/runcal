import Link from 'next/link';
import { ld } from '@/lib/seo';
import { RUN_CITIES } from '@/lib/runs';

export const metadata = {
  title: 'How RunCal works: every feature, on the site and with Strava',
  description: 'The full guide to RunCal: find a race, say you are going, get reminders, join or host group runs and shakeout runs, share your page, and what connecting Strava adds.',
  alternates: { canonical: '/guide/' },
};

// [title, what it does, where to tap, [link, label]]
const SITE = [
  ['Find your race', 'The calendar opens on India’s flagship races. Each row shows the date, the city, the distances, the certification and whether entries are open.',
    'Tap “In your city”, pick your state and then your city, to see every race there. The chips filter by distance. Search finds any race, city or distance.', ['/', 'Open the calendar']],
  ['The race page', 'Everything about one race: date, distances, start times and cut-offs, when entries open and close, a countdown, race-morning weather and air quality, a finish-time calculator with splits, directions and places to stay.',
    'Tap any race in the calendar.', null],
  ['Say “I’m going”', 'See how many runners are going and which cities they are coming from. Only your city is counted. Your name is never shown next to a race.',
    'On a race page, tap I’m going and pick your distance. My race card makes a picture with your name and the days to go, ready to share.', null],
  ['Follow races', 'Keep the races you care about on one list, with their entry dates.',
    'Tap the bell on a race row, or Follow on its page. Add to calendar puts race day in your phone.', null],
  ['Join a run', `Open group runs hosted by runners in ${RUN_CITIES.join(', ')}. Each shows the time, meeting point, distance and how many have joined.`,
    'Open Runs, tap a run, then Join this run. Use Weekdays, Weekend or the city filter to narrow the list.', ['/runs/', 'See open runs']],
  ['Host a run', 'Hosting takes a minute. Pick a kind of run, a day, a time and a meeting point. Paste a Google Maps link, or pin where you are standing. Add your run club, or two clubs hosting together. You see who joined by first name, and after the run you can tick who showed up.',
    'Tap Host a run. When it is live, send the ready-made invite on WhatsApp.', ['/runs/?new=1', 'Host a run']],
  ['Birthday runs', 'Running your age in kilometres, or just a lap with friends? Host it as a birthday run. It gets its own badge and friends can find it under Birthdays.',
    'Tap Host a run, then Birthday run. Put your distance in and send the invite.', ['/runs/?new=1', 'Host a birthday run']],
  ['Shakeout runs', 'A short, easy group run in the days before a flagship race. Hosting opens two weeks before race day, and the form arrives filled in.',
    'On a flagship race page in its last two weeks, tap Host one, or tap a shakeout to join it.', ['/shakeout-runs/', 'About shakeout runs']],
  ['Volunteer', 'Not running? Join a run as a volunteer for water, photos, pacing or sweeping. The host sees who is helping, and volunteers never take a runner’s place.',
    'Open a run and tap Volunteer to help.', null],
  ['Your runs in your calendar', 'One private link puts every run you host or join into Google, Apple or Outlook calendar, and keeps it up to date.',
    'Open Runs, then My runs, then Your calendar.', ['/runs/?tab=mine', 'My runs']],
  ['Your page, one link', 'Pick a page name and your races and open runs live at one link for your bio or your running group.',
    'Open your account, choose a page name, then share it.', ['/account/', 'Set up your page']],
];

const STRAVA = [
  ['Sign in with Strava', 'One tap on the orange Strava button and you have a RunCal account. No password, no email. On a phone it opens the Strava app to approve.',
    'Tap Strava at the top of any page, or Continue with Strava wherever RunCal asks you to sign in.'],
  ['Your Strava runs, only for you', 'Your runs come in by themselves, with distance, pace and splits. They are shown to you alone, never to other runners.',
    'Open your account. New runs come in on their own every few hours.'],
  ['Tick off the race you ran', 'When one of your Strava runs matches a race you said you were going to, you can mark it as run.',
    'On your account, tap “This is … , tick it off” next to the run.'],
  ['Road to your race', 'On a race you are going to, see what you have actually run since you added it: your own numbers from Strava. It reports; it does not coach or predict.',
    'Open the race page while signed in with Strava.'],
  ['A few lines under each run', 'Each new run gets a short block at the end of its Strava description: 🏃 your own numbers for the month and your streak, then a small RunCal.link, set one blank line below whatever is above it. With no race ahead it adds one short 💬 quote. Going to a race? It shows 🗓️ the days left instead, at the milestones that matter: 100, 50, 30, 21, 14, 7 and the last three. Whatever you wrote stays exactly as it is.',
    'On from the start. Turn it off with the switch under Strava on your account.'],
  ['Rides get their own', 'A ride gets a block of its own, counted only against your rides: 🚴 “4 rides · 186 km · 1,240 m climbed this month”, and 🔥 how many days or weeks you have kept riding. A century, your longest ride of the month, or a group ride you joined becomes the ride’s name.',
    'Nothing to do. Rides never count towards a run streak or a race.'],
  ['Walks, kept simple', 'A walk gets one plain line: 🚶 “3rd walk this week · 14.2 km walked this month”, and the days in a row once there are a few.',
    'Nothing to do. Other activities, like swims or workouts, are left as they are.'],
  ['Moments it notices', 'Some runs earn a moment: your first half marathon, marathon or 100K ride, “Marathon day” on race day, the group run you joined with who hosted it and how many ran with you, or your longest run since you signed up for a race. If the activity still has Strava’s own name, like “Morning Run”, the moment becomes its name. A name you wrote is never replaced; the moment then sits in the block as a 🏅 line.',
    'Nothing to do. It comes from runs you host or join and races you are going to.'],
  ['Race day, named', 'On race day your run, if it still has Strava’s own name and is at least half the race distance, is named after the race and your distance and marked a race. A name you wrote stays. Rename ours and RunCal never touches the name again.',
    'Say I’m going on the race page. The same switch on your account turns it off.'],
  ['Your running at a glance', 'Your account shows this week, this month and this year, your week streak, your longest run this year, your best pace on a run of 5K or more, and a bar for each of the last twelve weeks. Only your own runs, nothing predicted.',
    'Open your account once Strava is connected.'],
  ['Your goals', 'Set goals for running, riding or walking: kilometres a week, a month, a quarter or a year, or how many times a week. Your account shows your progress and your mileage for each, and each activity can carry a 🎯 line like “112 of 150 km this month”.',
    'Open your account, pick a period on the Goals card and tap a number. Tap it again to clear it.'],
  ['Names from the day', 'Turn this on and an activity that still has Strava’s own name gets one made from its own facts: the day, the hour, the distance, the climbing, your streak or the days to your race. “Sunday dawn 10K”, “Hill 7.4K run, Wednesday evening · day 9 of the streak”, “Race-eve 4K shakeout” the day before a race. Off until you turn it on.',
    'Open your account and tick “Otherwise, a name from its own day” under Strava.'],
  ['Choose what goes in', 'Every part of the lines has its own switch: runs, rides and walks each on or off, the goal line, the quote and its kind (grit, calm or any), the days to your race, moments as names, and the race-day name.',
    'Open your account. The switches sit under Strava, and each one saves as you tap it.'],
  ['Tag your runs', 'Mark any run as Competition and it shows on Strava as a race. For a cause is kept on RunCal, since Strava has no place for it.',
    'Open your account and tick the box next to the run.'],
  ['Disconnect any time', 'Disconnecting removes your Strava runs from RunCal and RunCal from your Strava apps.',
    'Open your account and tap Disconnect under Strava.'],
];

const Block = ({ items }) => (
  <div className="guide">
    {items.map(([title, what, how, link]) => (
      <section className="card" key={title}>
        <h3>{title}</h3>
        <p>{what}</p>
        <p className="how"><b>How:</b> {how}</p>
        {link && <div className="btn-row"><Link className="btn small" href={link[0]}>{link[1]}</Link></div>}
      </section>
    ))}
  </div>
);

export default function Guide() {
  return (
    <main className="page page-narrow">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld({
        '@context': 'https://schema.org', '@type': 'HowTo', name: 'How to use RunCal',
        step: [...SITE, ...STRAVA].map(([name, what, how], i) => ({ '@type': 'HowToStep', position: i + 1, name, text: `${what} ${how}` })),
      })} />
      <header className="page-head">
        <h1>How RunCal works</h1>
        <p>See who’s running, and go together. Every feature, what it does and where to tap.</p>
      </header>
      <nav className="guide-jump" aria-label="On this page"><a href="#site">On the website</a><a href="#strava">With Strava</a></nav>
      <h2 id="site" className="guide-h">On the website</h2>
      <Block items={SITE} />
      <h2 id="strava" className="guide-h">With Strava</h2>
      <Block items={STRAVA} />
      <p className="src" style={{ marginTop: 16 }}>Organising a race? <Link href="/submit/">Add or claim it</Link>. Something not working? Write to <a href="mailto:hello@aakashkamdi.com">hello@aakashkamdi.com</a>.</p>
    </main>
  );
}
