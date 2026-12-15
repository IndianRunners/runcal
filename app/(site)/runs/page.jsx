import Runs from '@/components/runs/Runs';
import { StravaReturn } from '@/components/runs/Strava';
import { cities } from '@/lib/catalog';

export const metadata = {
  title: 'Daily runs: plan your week, find a group run',
  description: 'Plan your runs, link them to your calendar, and find open group runs near you. Private unless you open a run for others to join.',
  alternates: { canonical: '/runs/' },
};

export default function RunsPage() {
  return (
    <main className="page">
      <header className="page-head">
        <h1>Daily runs</h1>
        <p>Plan your week and link it to your calendar. Keep a run to yourself, or open it so others can join.</p>
      </header>
      <StravaReturn />
      <Runs cities={cities.map((c) => c.name)} />
    </main>
  );
}
