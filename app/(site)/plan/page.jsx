import Week from '@/components/account/Week';
import { races } from '@/lib/catalog';

export const metadata = {
  title: 'Your training plan',
  description: 'Your week to race day, built from your own Strava runs: mileage, long run, strength, recovery and nutrition.',
  robots: { index: false, follow: false },
  alternates: { canonical: '/plan/' },
};

// The same list the account page gives its cards: every race with a date, its
// distances, and where its registration stands. The plan picks from it the way
// the race goal already does.
export default function PlanPage() {
  const list = races.filter((r) => r.id).map((r) => ({
    id: r.id, slug: r.slug, name: r.name, city: r.city, editionId: r.next?.id ?? null,
    date: r.next?.date ?? null, hasNext: !!r.next, buckets: r.buckets,
  }));
  return (
    <main className="page page-narrow">
      <header className="page-head">
        <h1>Your training plan</h1>
        <p className="muted">Your week to race day, built from your own runs. General guidance, not medical advice.</p>
      </header>
      <Week races={list} />
    </main>
  );
}
