import Weekend from '@/components/calendar/Weekend';
import { upcoming, row, BUILD_DAY } from '@/lib/catalog';

export const metadata = {
  title: 'Running races this weekend in India',
  description: 'The marathons, half marathons and 10Ks happening in India this Saturday and Sunday, and the next ones after that.',
  alternates: { canonical: '/weekend/' },
};

export default function WeekendPage() {
  return (
    <main className="page">
      <Weekend rows={upcoming.filter((r) => r.next.date).slice(0, 30).map(row)} buildDay={BUILD_DAY} />
    </main>
  );
}
