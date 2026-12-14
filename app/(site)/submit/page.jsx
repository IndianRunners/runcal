import { Suspense } from 'react';
import SubmitForm from '@/components/SubmitForm';
import { races } from '@/lib/catalog';

export const metadata = {
  title: 'Add or claim your race',
  description: 'Organisers: list your race on RunCal for free, or claim an existing listing to get a verified badge and keep the details right.',
  alternates: { canonical: '/submit/' },
};

export default function SubmitPage() {
  const options = races.map((r) => ({ id: r.id, slug: r.slug, name: r.name, city: r.city })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <main className="page page-narrow">
      <header className="page-head">
        <h1>Add or claim your race</h1>
        <p>Free for every organiser. Each submission is checked by a person before it goes live. A claimed race shows a verified badge, and you can send corrections at any time.</p>
      </header>
      <Suspense fallback={null}><SubmitForm races={options} /></Suspense>
    </main>
  );
}
