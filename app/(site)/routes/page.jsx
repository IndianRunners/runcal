import Routes from '@/components/routes/Routes';
import { cities } from '@/lib/catalog';
import STOPS from '@/data/journey.json';

export const metadata = {
  title: 'Your running, drawn: Srinagar to Kanyakumari, and every route at once',
  description: 'Sign in and see how far down India your year of running takes you, from Srinagar to Kanyakumari, and watch every route you have run draw itself, to save as a picture or a video.',
  alternates: { canonical: '/routes/' },
};

// The stops with a race coming up on the calendar.
const races = STOPS.map((s) => cities.find((c) => c.name === s.name && c.count > 0)).filter(Boolean).map(({ slug, name }) => ({ slug, name }));

export default function RoutesPage() {
  return (
    <main className="page page-narrow">
      <header className="page-head">
        <h1>Your running, drawn</h1>
      </header>
      <Routes races={races} />
    </main>
  );
}
