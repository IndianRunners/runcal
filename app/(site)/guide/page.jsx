import Link from 'next/link';
import { ld } from '@/lib/seo';
import { RUN_CITIES } from '@/lib/runs';
import Icon from '@/components/ui/Icon';

export const metadata = {
  title: 'How RunCal works: every feature, on the site and with Strava',
  description: 'Every RunCal feature in one line: find a race, say you are going, join or host group runs and shakeouts, your page, and what Strava adds. Ideas welcome.',
  alternates: { canonical: '/guide/' },
};

const MAIL = 'hello@aakashkamdi.com';
const IDEA = `mailto:${MAIL}?subject=${encodeURIComponent('RunCal feature idea')}&body=${encodeURIComponent('My idea:\n\nWhy it would help me:\n\nMy city (optional):\n')}`;

// Short on purpose: one line on what it does, one line on where to tap.
// [icon, title, what it does, how, [link, label]]
const GROUPS = [
  { id: 'races', title: 'Find a race', items: [
    ['cal', 'The calendar', 'Every race on one calendar: date, city, distances and whether entries are open. The home page keeps to the flagship ones.', 'Open all races. Tap a day, filter by place or distance, or search. Short links work: runcal.link/pune.', ['/races/', 'See all races']],
    ['trophy', 'The race page', 'Start times, cut-offs, entry dates, a countdown, race-morning weather and a finish-time calculator.', 'Tap any race.'],
    ['badge', 'Race checklist', 'Certification, road closures, water, medical help, route map and more, each with its source. What we could not find is listed too, with a message to ask the organiser.', 'Home, then Check a race. It is on each race page too.', ['/checklist/', 'Check a race']],
    ['pin', 'Follow a runner live', 'The races that let family follow a runner on race day, and where.', 'Check a race, then Live tracking.', ['/checklist/#live', 'See them']],
    ['check', 'Say “I’m going”', 'See how many are going and from which cities, and, once you are going too, who: names with their Strava and Instagram.', 'On a race page, tap I’m going and pick your distance.'],
    ['bell', 'Follow a race', 'Keep the races you care about on one list.', 'Tap the bell on a race, or Follow on its page.'],
  ] },
  { id: 'together', title: 'Run together', items: [
    ['users', 'Join a run', `Group runs in ${RUN_CITIES.join(', ')}, with the time, place and who is coming.`, 'Open Runs, tap a run, then Join.', ['/runs/', 'See runs']],
    ['users', 'Find a run buddy', 'Runners in your city who asked to be found too, nearest pace first, with a race you are both going to.', 'Runs, then tick Find me a run buddy.', ['/runs/', 'Find one']],
    ['plus', 'Host a run', 'Pick a day, a time and a meeting point. Send the invite on WhatsApp.', 'Tap Host a run.', ['/runs/?new=1', 'Host a run']],
    ['badge', 'Birthday runs', 'Run your age in kilometres with friends.', 'Host a run, then pick Birthday run.'],
    ['cal', 'Birthday goal', 'Run your age, run the date, move every day of your birthday month, or your age in km across it. Your dashboard counts down from two weeks before.', 'Account, under Birthday.'],
    ['users', 'Club pages', 'What PuneRunners and Morning Pedal have coming up, runs and rides, in one place.', 'Open the club’s page, join one, or host one in its name.', ['/clubs/punerunners/', 'See PuneRunners']],
    ['route', 'Shakeout runs', 'A short, easy group run in the two weeks before a big race.', 'On a race page, tap Shakeout run or join one.', ['/shakeout-runs/', 'About shakeouts']],
    ['users', 'Breakfast after the race', 'Sit down with other runners once you have your medal. Opens two weeks before a big race.', 'On a race page, tap Breakfast after, or join one.'],
    ['chat', 'Coming alone', 'Say so when you join, and the others coming know to say hi.', 'Tick I’m coming alone before you tap Join. Switch on Show me in your account.'],
    ['repeat', 'People you’ve run with', 'Everyone the host ticked at the same runs as you, with their Instagram or Strava.', 'Runs, then My runs. It fills after your first ticked run.'],
    ['chat', 'Volunteer', 'Help with water, photos, pacing or sweeping.', 'Open a run and tap Volunteer to help.'],
    ['repeat', 'Runs in your calendar', 'One private link keeps every run you host or join in your phone’s calendar.', 'Runs, then My runs, then Your calendar.'],
  ] },
  { id: 'page', title: 'Your page', items: [
    ['share', 'One link for your bio', 'Your races and open runs on one page.', 'Account, then choose a page name.', ['/account/', 'Set up your page']],
  ] },
  { id: 'strava', title: 'With Strava', items: [
    ['route', 'Sign in with Strava', 'One tap. No password, no email.', 'Tap Strava at the top of any page.'],
    ['lock', 'Your runs, only for you', 'Your runs come in by themselves. Only you can see them.', 'Open your account.'],
    ['check', 'Tick off your race', 'Mark the run that was your race.', 'Account, then tap “tick it off” next to the run.'],
    ['clock', 'Road to your race', 'What you have run since you signed up for a race.', 'Open the race page.'],
  ] },
  { id: 'lines', title: 'Lines on your Strava activities', items: [
    ['edit', 'A few lines under each activity', 'Your month, your streak, and a short quote or the days to your race. Your own text never changes.', 'Off until you turn it on in your account.'],
    ['pin', 'Weather', 'Temperature, and humidity when it is high, at your start, like “29°C · humid 78%”. Air quality can join it. Indoor sessions get none.', 'Both are off until you tick them in your account.'],
    ['clock', 'Before sunrise, and by moonlight', 'An early start gets “Done 12 min before sunrise”, from where you started. A run in the dark on the night of a full moon says so. Indoor sessions get none.', 'With your lines on. Switch it off in your account.'],
    ['route', 'Cities on the way south', 'Your year’s running, laid from Srinagar to Kanyakumari: the run that carries you past a city says “Srinagar to Agra run in 2026 · 839 km”.', 'With your lines on, once your whole Strava history is in.'],
    ['trophy', 'Moments', 'First half marathon, first 100K ride, first 1.9K swim, race day, a group run, your longest run in a while.', 'With your lines on.'],
    ['badge', 'Race-day story', 'On your race, the lines change: what makes that race special, your first or how many times you have gone that far, a personal best, how you finished, and the runs it took to get there.', 'With your lines on, say I’m going on the race page before the day.'],
    ['repeat', 'Speed sessions', 'Intervals are read from your watch’s laps: “6 × 800 m · 3:12 average · 4 s a rep quicker than on 9 Dec”. It takes the place of the quote.', 'With your lines on. Use the lap button or a workout on your watch.'],
    ['cal', 'Race-day name', 'Your race-day run is named after the race and marked a race.', 'With your lines on, say I’m going on the race page.'],
    ['search', 'Names from the day', 'Plain “Morning Run” becomes the one thing worth saying about it: “Negative split 10K”, “Humid dawn 8K”, “Long 21K” or “Hilly 9K trek · 740 m up”. Pacing comes from your own km splits; easy, quick and long are next to your last four weeks; hot and humid come from the weather at your start, if you turned the temperature on.', 'Off until you tick it in your account.'],
    ['bellOn', 'Pick what goes in', 'A switch for each line, and the kind of quote: grit, calm or any.', 'Account, under Strava.'],
    ['badge', 'Tag a run', 'Competition shows on Strava as a race.', 'Account, tick the box next to the run.'],
  ] },
  { id: 'multisport', title: 'Triathlon and duathlon', items: [
    ['route', 'Swims too', 'Swims get their own line, goals and kilometres, next to your runs and rides.', 'On from the start. Switch them off in your account.'],
    ['repeat', 'Bricks and duathlon sessions', 'A run straight off the bike is named “Brick · 40K ride → 6K run”. A run before the ride too makes it a duathlon session.', 'Account, tick “I train for triathlon or duathlon”.'],
    ['cal', 'Your build to race day', 'On a race you are going to: base, build, peak and taper, where you are now, and your hours in each.', 'Tick the same switch and pick 12, 16, 20 or 24 weeks.'],
  ] },
  { id: 'goals', title: 'Goals and numbers', items: [
    ['trophy', 'Goals', 'Kilometres a week, month, quarter or year, hours a week, or times a week. For runs, rides, walks and swims.', 'Account, pick a period, tap a number.'],
    ['clock', 'Training weeks', 'Hours each week by sport, with build weeks and lighter weeks marked against your own last four.', 'Open your account.'],
    ['check', 'Race goal', 'A distance, then a time (sub-60 10K, sub-2:30 half, sub-4 marathon) or just for fun. Shows the pace it needs next to your own.', 'Account, tap a distance, then a target.'],
    ['cal', 'Training plan', 'Week-by-week kilometres and long runs to your next race, built from your own last four weeks.', 'Pick a race goal and tap I’m going on a race.'],
    ['route', 'Shoes and bikes', 'Kilometres on each pair and each bike, with a flag when shoes pass your limit.', 'Off until you tap “Track my shoes and bikes”.'],
    ['search', 'intervals.icu', 'Your fitness, fatigue and form, if you use intervals.icu.', 'Account, then Link intervals.icu.'],
    ['clock', 'Your running at a glance', 'A hello, today, your streak, this week and your next race up top. Add your year so far, or hide what you don’t need. Then month and year, best pace and twelve weeks of bars.', 'Open your account.'],
    ['share', 'Share your week, month or quarter', 'A picture of your kilometres, runs, time and streak, with what stands out next to your own past weeks: your biggest week of the last twelve, up on last month, early bird. As a story, an Instagram post or WhatsApp channel, or an X post, as a till receipt with every run on it, or as text for WhatsApp and Reddit.', 'Account, under Share your week.'],
    ['route', 'Your running, drawn', 'How far down India your year takes you, and every route drawing itself at once, to save as a picture or a video.', 'Sign in. It fills in from your own activities; the drawn routes need Strava.', ['/routes/', 'See yours']],
    ['route', 'Ground you’ve covered', 'A grid that colours in as you run or walk somewhere new, and your running number: the most days, N, on which you ran at least N km.', 'Sign in. The grid needs Strava; the number works with COROS and Garmin too.', ['/routes/', 'See yours']],
    ['repeat', 'Your regular routes', 'The routes you run again and again: how many times, your best there, and whether the last one was quicker.', 'Sign in. A route shows once you have run it three times.', ['/routes/', 'Your routes']],
    ['route', 'Your running dog', 'An Indie that runs when you do, looks at your shoes when you skip a few days, and earns a new collar at 100, 500 and 1,000 km. Name it, and tap to pet it.', 'Sign in. It goes by your runs and walks.', ['/routes/', 'Meet it']],
    ['users', 'The pets', 'At the top of the page: Adrak, a ginger cat who is always hungry. Laddoo, a golden retriever who loves everyone and brings the ball back. Elaichi, who would rather sleep. Mirch, who is up to something. Two more come if you ask them in, under Customize this page on your account: Mitthu, a parakeet who sings and rides on Laddoo, and Zed, a cyborg cat. Ask Zed about your week, your next race or what the others are up to; it brings food when you don’t. Every day each wakes up in a different temper, with a new habit. They chase, wrestle, steal the ball, wash each other and nap in a heap, or gang up three cats to one dog. Some days are lazy, some feisty. They know who looks after them, and jump when you say you’re going to a race. Once in a while one has a word about your race or your running. Tell them how you feel and they keep you company; that stays on your device. Now and then one asks for food, water, a pat or a game.', 'Tap one. Nap keeps it still and quiet.'],
    ['trophy', 'Your month or week as a wrap', 'The Strava Wrap for any month or week: your kilometres day by day, a mileage tracker, what you did, and how it stands against the one before. As cards or a video.', 'Pick Month or Week on the wrap page.', ['/stravawrap2026/#month', 'Make one']],
    ['trophy', 'Finish card', 'Any run or race as a card on your own photo: big numbers, a message, pace bars, your route, a tally of kilometres, or a debrief of how you paced it. As a story or a post, or see-through to lay on a photo.', 'Pick your run, then a look.', ['/finish/', 'Make one']],
    ['trophy', '3D finisher medal', 'Any run or race as a metal medal you can spin, with your route on the front and your time on the back. Save it as a picture or a video.', 'Pick your run, then the medal.', ['/finish/#medal', 'Make yours']],
    ['trophy', 'Race receipt', 'Your race as a paper receipt: time, splits, places and route. Signed in with Strava, your last race is ready to print. For the official time, paste your results link.', 'Open the page and press Print.', ['/finish/', 'Make one']],
    ['route', 'Mileage', 'Kilometres or hours for each sport, this week to this year.', 'Open your account.'],
    ['clock', 'Countdown on your toolbar', 'Days to your race in your browser, and the next races in your city.', 'On a computer, add the extension and pick your race.', ['/extension/', 'Get it']],
    ['x', 'Disconnect any time', 'Your Strava runs are removed from RunCal.', 'Account, then Disconnect.'],
  ] },
];
const ALL = GROUPS.flatMap((g) => g.items);

const Block = ({ items }) => (
  <div className="guide">
    {items.map(([icon, title, what, how, link]) => (
      <section className="card" key={title}>
        <h3><Icon name={icon} size={17} />{title}</h3>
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
        step: ALL.map(([, name, what, how], i) => ({ '@type': 'HowToStep', position: i + 1, name, text: `${what} ${how}` })),
      })} />
      <header className="page-head">
        <h1>How RunCal works</h1>
        <p>Every feature in one line, and where to tap. The long read: <Link href="/about/">RunCal, explained</Link>.</p>
      </header>
      <ol className="guide-start" aria-label="Start here">
        <li><b>Find</b> your race on the calendar.</li>
        <li><b>Tap</b> I’m going, or follow it.</li>
        <li><b>Run</b> with others before race day.</li>
      </ol>
      <nav className="guide-jump" aria-label="On this page">
        {GROUPS.map((g) => <a key={g.id} href={`#${g.id}`}>{g.title}</a>)}
        <a href="#suggest">Suggest a feature</a>
      </nav>
      {GROUPS.map((g) => (
        <div key={g.id}>
          <h2 id={g.id} className="guide-h">{g.title}</h2>
          <Block items={g.items} />
        </div>
      ))}
      <h2 id="suggest" className="guide-h">Suggest a feature</h2>
      <section className="card card-pad guide-idea">
        <h3><Icon name="mail" size={17} />Have an idea?</h3>
        <p>Tell us what would make RunCal better for you.</p>
        <div className="btn-row"><a className="btn primary" href={IDEA}>Email your idea</a></div>
        <p className="how">Or write to <a href={`mailto:${MAIL}`}>{MAIL}</a>. Organising a race? <Link href="/submit/">Add or claim it</Link>.</p>
      </section>
    </main>
  );
}
