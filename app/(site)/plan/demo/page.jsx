import Link from 'next/link';
import PlanDemo from '@/components/account/PlanDemo';

// A public demo of the training plan, with sample data: the same page a
// signed-in runner sees, with an invented runner. It reads nothing from
// Supabase and needs no session.
export const metadata = {
  title: 'Training plan demo (sample data)',
  description: 'A demo of the RunCal training plan, with sample data. The runner and every number on the page are made up.',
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
        <span>A demo of the training plan. The runner, the runs and the numbers here are made up.</span>
        <Link href="/plan/" style={{ textDecoration: 'underline' }}>Open your own</Link>
      </p>
      <header className="page-head">
        <h1>Your training plan</h1>
        <p className="muted">Your week to race day, built from your own runs. General guidance, not medical advice.</p>
      </header>
      <PlanDemo />
    </main>
  );
}
