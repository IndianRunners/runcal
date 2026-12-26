import Link from 'next/link';
import Pace from '@/components/tools/Pace';
import { crumbs, ld } from '@/lib/seo';

export const metadata = {
  title: 'Running pace calculator in km, with a pace band',
  description: 'Work out your pace per km, finish time or treadmill speed for a 5K, 10K, half marathon or marathon, and print the splits as a pace band.',
  alternates: { canonical: '/pace/' },
};

export default function Page() {
  return (
    <main className="page page-narrow">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Runner tools', '/tools/'], ['Pace calculator', '/pace/']]))} />
      <nav className="crumbs"><Link href="/tools/">Runner tools</Link><span>/</span><span>Pace calculator</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>Pace calculator</h1>
        <p>Change the time or the pace. The rest follows.</p>
      </header>
      <Pace />
    </main>
  );
}
