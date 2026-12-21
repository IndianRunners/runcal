import Wrap from '@/components/wrap/Wrap';

export const metadata = {
  title: 'Strava Wrap 2026: your year in motion',
  description: 'Your 2026 runs, rides, walks and swims as shareable cards, for the year, a month or a week: totals, mileage tracker, longest, best month, streaks, badges and a crew board. From Strava on RunCal, or your Strava export.',
  alternates: { canonical: '/stravawrap2026/' },
};

export default function WrapPage() {
  return (
    <main className="page page-narrow">
      <Wrap />
    </main>
  );
}
