import Runner from '@/components/runs/Runner';
import { races } from '@/lib/catalog';

// One static shell for every runner: vercel.json rewrites /@handle here and
// the page loads that runner in the browser.
export const metadata = {
  title: 'Runner',
  description: 'A runner’s calendar: the races they are going to and the open runs you can join.',
  robots: { index: false, follow: true },
};

export default function RunnerPage() {
  const index = Object.fromEntries(races.map((r) => [r.slug, { name: r.name, city: r.city }]));
  return (
    <main className="page page-narrow">
      <Runner races={index} />
    </main>
  );
}
