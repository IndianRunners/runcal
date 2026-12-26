import Compare from '@/components/race/Compare';
import { checklist } from '@/components/race/Checklist';
import { upcoming, BUILD_DAY } from '@/lib/catalog';
import { km } from '@/lib/distance';

export const metadata = {
  title: 'Compare marathons and races in India',
  description: 'Put two or three Indian races side by side: date, distances, start times, cut-offs, registration, certification, water, medical help and live tracking.',
  alternates: { canonical: '/compare/' },
};

const rows = upcoming.map((r) => {
  const e = r.next;
  // Cut-offs have their own line, and certification its own words.
  const found = checklist(r, e).yes.filter((x) => !['certified', 'cutoff'].includes(x.key));
  return {
    slug: r.slug, name: r.name, city: r.city, state: r.state, date: e.date, provisional: e.status === 'provisional', venue: e.venue, cert: r.cert,
    distances: [...e.distances].sort((a, b) => (km(b) ?? -1) - (km(a) ?? -1)), starts: e.start_times || {}, cutoffs: e.cutoffs || {},
    registration_opens: e.registration_opens, registration_closes: e.registration_closes,
    found: found.map((x) => ({ key: x.key, label: x.label, note: x.note, old: x.old })),
  };
}).sort((a, b) => a.name.localeCompare(b.name));

export default function ComparePage() {
  return (
    <main className="page">
      <header className="page-head">
        <h1>Compare races</h1>
        <p>Pick two or three. The link keeps your picks, so you can send it to a friend.</p>
      </header>
      <Compare races={rows} buildDay={BUILD_DAY} />
    </main>
  );
}
