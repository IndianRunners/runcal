import Link from 'next/link';
import Runs from '@/components/runs/Runs';
import Buddies from '@/components/runs/Buddies';
import StravaReturn from '@/components/runs/StravaReturn';
import { upcoming, slugify } from '@/lib/catalog';
import { RUN_CITIES } from '@/lib/runs';
import CLUBS from '@/data/clubs.json';

export const metadata = {
  title: 'Group runs and shakeout runs in India: join one or host your own',
  description: `Open group runs in ${RUN_CITIES.slice(0, -1).join(', ')} and ${RUN_CITIES.at(-1)}, and shakeout runs in race week. Join in one tap, host in a minute, invite friends on WhatsApp.`,
  alternates: { canonical: '/runs/' },
};

export const runRaces = () => upcoming.filter((r) => r.next.date).map((r) => ({ slug: r.slug, name: r.name, city: r.city, date: r.next.date, flagship: r.flagship }));

export default function RunsPage() {
  return (
    <main className="page">
      <header className="page-head">
        <h1>Runs</h1>
        <p>Join an open run or host your own. Shakeout runs open two weeks before every flagship race.</p>
      </header>
      <StravaReturn />
      <Runs races={runRaces()} />
      <Buddies />
      <nav className="browse" aria-label="Runs by city">
        <h2>Runs by city</h2>
        <p>{RUN_CITIES.map((c) => <Link key={c} href={`/runs/${slugify(c)}/`}>{c}</Link>)}<Link href="/shakeout-runs/">Shakeout runs</Link></p>
        <h2 style={{ marginTop: 14 }}>Clubs</h2>
        <p>{CLUBS.map((c) => <Link key={c.slug} href={`/clubs/${c.slug}/`}>{c.name}</Link>)}</p>
      </nav>
    </main>
  );
}
