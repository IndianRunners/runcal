import Link from 'next/link';
import { upcoming, cities, SITE, BUILT_AT } from '@/lib/catalog';
import { RUN_CITIES } from '@/lib/runs';
import { ld, crumbs } from '@/lib/seo';

export const metadata = {
  title: 'RunCal explained: how India’s race calendar works, and how to use it',
  description: 'The full guide to RunCal: finding marathons, half marathons and 10Ks in India, saying you are going, hosting and joining group runs and shakeouts, and what Strava adds: goals, streaks, a training plan and lines on your activities.',
  alternates: { canonical: '/about/' },
  openGraph: { type: 'article' },
};

// One article, written to be read top to bottom or jumped into. Every claim
// here is something the site does today; nothing promised.
const PARTS = [
  { id: 'what', title: 'What RunCal is', body: [
    'RunCal is a calendar of running races in India: marathons, half marathons, 10Ks, 5Ks, ultras, and triathlons and duathlons. Each race has its date, city, distances, start times, cut-offs and when entries open and close.',
    'It is built around three things runners actually do: find the next race, get there with friends, and train for it. The calendar is public. Saying you are going, hosting runs and the Strava dashboard need an account, made in one tap with Strava.',
  ] },
  { id: 'honest', title: 'How the facts are kept honest', body: [
    'Every race detail comes from the organiser’s own page or a named public source. When a detail is not published (an entry fee, a cut-off, a start time) the page shows nothing rather than a guess. A race whose date is not out says “Date to be announced”.',
    'The “going” count on a race is the number of real accounts that said so. Nobody’s name is shown next to a race; only cities are counted. Your Strava data is shown to you alone.',
  ] },
  { id: 'find', title: 'Finding a race', body: [
    'The calendar lists every upcoming race by date. Filter by city, distance or month, or press / (or tap the search icon) to search by name, city or distance.',
    'Each race has a badge for its entries: opening soon, open, closing in a few days, or closed. Race pages add a countdown, race-morning weather and air quality as race day gets near, a finish-time calculator for your pace, a share card for WhatsApp and Instagram, and Add to calendar.',
    'Browse by city, by distance or by month from the calendar, or subscribe to the whole calendar in any calendar app with the calendar feed.',
  ] },
  { id: 'going', title: 'Saying you are going, and following', body: [
    'On a race page, tap I’m going and pick your distance. The race joins your list, and the count of runners going goes up by one. Tap the bell to follow a race without committing.',
    'Signing in is Strava only, and Strava does not share email addresses, so following a race keeps it on your list. Older accounts made with an email address still get an email when entries open and 7, 3 and 1 days before they close, with one-click unsubscribe.',
  ] },
  { id: 'runs', title: 'Group runs, shakeouts and birthday runs', body: [
    `Runs is where runners in ${RUN_CITIES.join(', ')} host and join group runs. Every run shows when, where to meet (with a map), the distance and who is coming.`,
    'Hosting takes a few taps. Pick a kind (Community run, Run with partners, Long run, Birthday run or Shakeout) and it fills in the distance, the limit and a first line. Then a day, a time and a meeting point. How long it lasts is worked out from the distance. Share the invite on WhatsApp.',
    'A shakeout run is a short, easy run in the days before a big race. Shakeouts open two weeks before flagship races, and everyone running that race can see and join them. Birthday runs are for running your age in kilometres with friends.',
    'Runs can be open (anyone can join) or private (only you see them), can repeat every week, and can take volunteers for water, photos, pacing or sweeping. One private calendar link keeps every run you host or join in your phone’s calendar.',
  ] },
  { id: 'page', title: 'Your page', body: [
    'Pick a page name and RunCal gives you runcal.link/@yourname: your races and open runs on one link for your bio. It is off until you choose a name, and can be hidden again any time.',
  ] },
  { id: 'strava', title: 'Signing in with Strava', body: [
    'Tap Strava at the top of any page. On a phone or iPad it opens the Strava app; on a computer, Strava’s website. Approve, and you are back on RunCal, signed in. No password and no email.',
    'RunCal reads your activities (runs, rides, walks and swims) so your dashboard can count them. Disconnect any time from your account: your Strava activities are removed from RunCal and Strava is told to drop the link.',
  ] },
  { id: 'lines', title: 'What RunCal adds to your Strava activities', body: [
    'RunCal can add a few short lines under each new activity: your month so far, your streak, progress on your goal, the days to your next race, and sometimes a short quote. It is off until you turn it on, with the switch on your account page. Your own words are never changed.',
    'Moments get named: first half marathon, first 100K ride, first 1.9K swim, race day, a group run, your longest run in a while. A race-day run is named after the race and marked a race on Strava. With “Names from the day” on, a plain “Morning Run” becomes something like “Sunday dawn 10K”.',
    'The switch sits on your account page, under Strava, in the open: “Add RunCal’s lines to my Strava activities”. Once it is on, each line has its own switch under “Choose which lines”. Unticking the switch itself turns them all off, after you confirm.',
  ] },
  { id: 'dashboard', title: 'Your dashboard', body: [
    'The account page opens with a hello and four tiles: what you did today, your streak in days and weeks, this week’s kilometres against your plan or goal, and the days to your next race.',
    'Below that: goals for the week, month, quarter or year (kilometres, hours or times a week, for each sport), mileage by sport, twelve weeks of training hours with build and lighter weeks marked, and optional shoe and bike kilometres with a flag when shoes pass your limit.',
  ] },
  { id: 'plan', title: 'Race goals and the training plan', body: [
    'Pick a distance (5K, 10K, half or marathon), then a time (for example sub-60 10K, sub-2:30 half or sub-4 marathon) or just for fun. RunCal shows the pace the time needs next to your own recent average and fastest pace.',
    'Say you are going to a race of that distance and a week-by-week plan appears: this week’s kilometres and long run, and a bar for every week to race day. It is rebuilt each week from your own last four weeks: never more than 10% up in a week, every fourth week lighter, then a taper. It is a guide, not a coach.',
  ] },
  { id: 'multisport', title: 'Triathlon and duathlon', body: [
    'Swims count like runs and rides. Turn on “I train for triathlon or duathlon” and a run straight off the bike is named a brick (“Brick · 40K ride → 6K run”), a run, ride and run becomes a duathlon session, and race pages show your build to race day: base, build, peak and taper, with your hours in each.',
    'Already on intervals.icu? Link it to see your fitness, fatigue and form next to everything else.',
  ] },
  { id: 'organisers', title: 'For organisers', body: [
    'Organisers can send a race for review from For organisers. Once checked against the official page it appears on the calendar, with its own page, share card and calendar entry.',
  ] },
  { id: 'principles', title: 'How RunCal should work', body: [
    'No guessed data: a blank beats a wrong number. Counts are real people, never padded. Your activity data is yours: shown to you, removed when you leave. India time everywhere: weeks start Monday, days turn at midnight IST.',
    'Small and quick: one tap where a form would do, a sensible default for everything, and nothing on screen that does not help you run.',
  ] },
];

const STEPS = [
  ['Find your race', 'Open the calendar, filter by your city or distance, and open a race.'],
  ['Say you are going', 'Tap I’m going and pick your distance. Tap the bell for races you are still deciding on.'],
  ['Sign in with Strava', 'Tap Strava at the top. Your activities start counting on your dashboard.'],
  ['Set a goal', 'On your account, pick a race goal and a weekly or monthly goal.'],
  ['Follow the plan', 'Check this week’s kilometres and long run, and run with others: join or host a group run.'],
];

const FAQ = [
  ['Which races are on RunCal?', `India’s flagship marathons and big-city races, plus smaller races, ultras and triathlons: ${upcoming.length} upcoming races in ${cities.filter((c) => c.count).length} cities at the last update.`],
  ['Does RunCal change what I wrote on Strava?', 'No. If you turn it on, it adds its own few lines at the end of a new activity and only ever updates those lines. It is off until you turn it on, and you can switch it off any time.'],
  ['Who can see my Strava activities?', 'Only you. Strava’s rules allow an app to show a runner’s data only to that runner, and RunCal follows them.'],
  ['Why did my sign-in open the Strava website instead of the app?', 'In some in-app browsers (Instagram, WhatsApp) and in RunCal saved to the home screen, the Strava app would return you to a different browser, so RunCal uses Strava’s website there. Opening runcal.link in Safari or Chrome uses the app.'],
  ['How is the training plan made?', 'From your own last four weeks of runs: at most 10% more a week, every fourth week lighter, then a taper to race day. It changes as you run.'],
  ['How do I suggest a feature or report a wrong race detail?', 'Use Suggest a feature at the bottom of any page. For a correction, include a link to the organiser’s page.'],
];

export default function About() {
  return (
    <main className="page page-narrow">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld({
        '@context': 'https://schema.org', '@type': 'Article', headline: 'RunCal explained: how India’s race calendar works, and how to use it',
        dateModified: BUILT_AT, inLanguage: 'en-IN', mainEntityOfPage: `${SITE}/about/`,
        author: { '@id': `${SITE}/#org` }, publisher: { '@id': `${SITE}/#org` },
      })} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld({
        '@context': 'https://schema.org', '@type': 'HowTo', name: 'How to use RunCal for your next race',
        step: STEPS.map(([name, text], i) => ({ '@type': 'HowToStep', position: i + 1, name, text })),
      })} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      })} />
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], ['RunCal explained', '/about/']]))} />

      <header className="page-head">
        <h1>RunCal, explained</h1>
        <p>How India’s race calendar works, and how to get the most from it. For the short version, see <Link href="/guide/">every feature in one line</Link>.</p>
      </header>

      <nav className="card card-pad toc" aria-label="On this page">
        <ol>
          <li><a href="#start">Start in five steps</a></li>
          {PARTS.map((p) => <li key={p.id}><a href={`#${p.id}`}>{p.title}</a></li>)}
          <li><a href="#faq">Questions</a></li>
        </ol>
      </nav>

      <article className="card card-pad prose">
        <section id="start">
          <h2>Start in five steps</h2>
          <ol>{STEPS.map(([t, x]) => <li key={t}><b>{t}.</b> {x}</li>)}</ol>
          <div className="btn-row"><Link className="btn primary" href="/">Open the calendar</Link><Link className="btn" href="/runs/">See group runs</Link></div>
        </section>
        {PARTS.map((p) => (
          <section key={p.id} id={p.id}>
            <h2>{p.title}</h2>
            {p.body.map((t) => <p key={t.slice(0, 24)}>{t}</p>)}
          </section>
        ))}
        <section id="faq">
          <h2>Questions</h2>
          {FAQ.map(([q, a]) => <div key={q}><h3>{q}</h3><p>{a}</p></div>)}
        </section>
      </article>
    </main>
  );
}
