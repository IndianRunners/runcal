import Account from '@/components/account/Account';
import { races, BUILD_DAY } from '@/lib/catalog';
import { daysBetween } from '@/lib/dates';
import cities from '@/data/cities.json';

export const metadata = { title: 'Your races', robots: { index: false, follow: false } };

export default function AccountPage() {
  const list = races.filter((r) => r.id).map((r) => ({
    id: r.id, slug: r.slug, name: r.name, city: r.city, editionId: r.next?.id ?? null,
    date: r.next?.date ?? null, hasNext: !!r.next, buckets: r.buckets,
    // Race-week details only for races close enough to need them; builds run three times a day.
    week: r.next?.date && daysBetween(BUILD_DAY, r.next.date) >= -1 && daysBetween(BUILD_DAY, r.next.date) <= 8
      ? { coords: cities[r.city] || null, start_times: r.next.start_times || null, distances: r.next.distances || [], cutoffs: r.next.cutoffs || null } : null,
    registration_opens: r.next?.registration_opens || null, registration_closes: r.next?.registration_closes || null,
  }));
  return (
    <main className="page page-narrow">
      <Account races={list} buildDay={BUILD_DAY} />
    </main>
  );
}
