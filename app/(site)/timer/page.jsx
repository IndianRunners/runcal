import Link from 'next/link';
import Timer from '@/components/tools/Timer';
import { crumbs, ld } from '@/lib/seo';

export const metadata = {
  title: 'Run-walk interval timer for your phone',
  description: 'A run-walk timer that runs in your browser: set the run, the walk and the rounds, and it beeps at every change. No app to install.',
  alternates: { canonical: '/timer/' },
};

export default function Page() {
  return (
    <main className="page page-narrow">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Runner tools', '/tools/'], ['Run-walk timer', '/timer/']]))} />
      <nav className="crumbs"><Link href="/tools/">Runner tools</Link><span>/</span><span>Run-walk timer</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>Run-walk timer</h1>
        <p>Set it, start it, put your phone in your hand.</p>
      </header>
      <Timer />
    </main>
  );
}
