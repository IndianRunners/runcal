import Link from 'next/link';
import PlanDemo from '@/components/account/PlanDemo';

// A local preview of the training plan, with sample data. Not linked from the
// site and not part of what ships: the plan itself is behind the runner's own
// opt-in, so this page exists to look at it without one.
export const metadata = {
  title: 'Training plan preview (sample data)',
  description: 'A preview of the RunCal training plan with sample data. Every name and number on the page is made up.',
  robots: { index: false, follow: false },
};

export default function PlanDemoPage() {
  return (
    <main className="page page-narrow">
      <p style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, margin: '0 0 16px',
        padding: '10px 12px', border: '1px dashed var(--line-2)', borderRadius: 'var(--radius-sm)',
        background: 'var(--surface)', color: 'var(--muted)', fontSize: 13,
      }}>
        <b style={{ color: 'var(--ink)' }}>Sample data</b>
        <span>A preview of the training plan. The runner, the runs and the numbers here are made up.</span>
        <Link href="/plan/?state=off" style={{ textDecoration: 'underline' }}>The button, before opting in</Link>
      </p>
      <PlanDemo />
    </main>
  );
}
