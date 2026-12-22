import Finish from '@/components/race/Finish';
import { races } from '@/lib/catalog';

export const metadata = {
  title: 'Finish card and race receipt',
  description: 'Make a card of your race, or a receipt to print: the official time from the results, your route from Strava, COROS, Garmin or a GPX, and your own photo. Story or post, or a see-through overlay for your photos.',
  alternates: { canonical: '/finish/' },
};

// Every race. The last edition's date when the data has it; the runner can set their own.
const list = races.map((r) => ({ slug: r.slug, name: r.name, city: r.city, date: r.last?.date || null, dists: (r.last || r.next)?.distances || [], results: r.last?.results_url || r.results_archive_url || null, timing: r.timing_partner || null }))
  .sort((a, b) => a.name.localeCompare(b.name));

export default function FinishPage() {
  return (
    <main className="page page-narrow">
      <header className="page-head">
        <h1>Finish card or receipt</h1>
        <p className="muted">Your official time and your route, to share or to print.</p>
      </header>
      <Finish races={list} />
    </main>
  );
}
