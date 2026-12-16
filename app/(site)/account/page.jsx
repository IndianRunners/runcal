import Account from '@/components/account/Account';
import { races, BUILD_DAY } from '@/lib/catalog';

export const metadata = { title: 'Your races', robots: { index: false, follow: false } };

export default function AccountPage() {
  const list = races.filter((r) => r.id).map((r) => ({
    id: r.id, slug: r.slug, name: r.name, city: r.city, editionId: r.next?.id ?? null,
    date: r.next?.date ?? null, hasNext: !!r.next, buckets: r.buckets,
    registration_opens: r.next?.registration_opens || null, registration_closes: r.next?.registration_closes || null,
  }));
  return (
    <main className="page page-narrow">
      <Account races={list} buildDay={BUILD_DAY} />
    </main>
  );
}
