import Link from 'next/link';
import Predict from '@/components/tools/Predict';
import { crumbs, ld } from '@/lib/seo';

export const metadata = {
  title: 'Race time predictor: 5K, 10K, half and marathon',
  description: 'Enter one race time and see what it suggests for a 5K, 10K, half marathon and marathon, with the pace per km for each.',
  alternates: { canonical: '/predict/' },
};

export default function Page() {
  return (
    <main className="page page-narrow">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Runner tools', '/tools/'], ['Race time predictor', '/predict/']]))} />
      <nav className="crumbs"><Link href="/tools/">Runner tools</Link><span>/</span><span>Race time predictor</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>Race time predictor</h1>
        <p>One race time, and what it suggests for the others.</p>
      </header>
      <Predict />
    </main>
  );
}
