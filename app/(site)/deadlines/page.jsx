import DeadlineTable from '@/components/DeadlineTable';
import { upcoming, row, BUILD_DAY } from '@/lib/catalog';

export const metadata = {
  title: 'Race registration deadlines in India',
  description: 'When entries open and close for every upcoming Indian running race. Follow a race to get an email 7, 3 and 1 day before registration closes.',
  alternates: { canonical: '/deadlines/' },
};

export default function DeadlinesPage() {
  const rows = upcoming.map(row);
  return (
    <main className="page">
      <header className="page-head">
        <h1>Registration deadlines</h1>
        <p>Every race with a published registration window, soonest first. Tap the bell and we email you 7 days, 3 days and 1 day before entries close.</p>
      </header>
      <DeadlineTable rows={rows} buildDay={BUILD_DAY} />
    </main>
  );
}
