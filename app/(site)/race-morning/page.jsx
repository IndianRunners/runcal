import Link from 'next/link';
import Morning from '@/components/tools/Morning';
import { crumbs, ld } from '@/lib/seo';
import { upcoming } from '@/lib/catalog';

const races = upcoming.flatMap((r) => Object.entries(r.next.start_times || {}).filter(([, t]) => /^\d\d:\d\d$/.test(t)).map(([d, t]) => ({ name: r.name, d, t })));

export const metadata = {
  title: 'Race morning planner: when to wake up, eat and leave',
  description: 'Give the start time of your race and work back to when to wake up, eat, leave home and be at the venue. Send the plan on WhatsApp.',
  alternates: { canonical: '/race-morning/' },
};

export default function Page() {
  return (
    <main className="page page-narrow">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Runner tools', '/tools/'], ['Race morning', '/race-morning/']]))} />
      <nav className="crumbs"><Link href="/tools/">Runner tools</Link><span>/</span><span>Race morning</span></nav>
      <header className="page-head" style={{ marginTop: 8 }}>
        <h1>Race morning</h1>
        <p>From the start time back to your alarm.</p>
      </header>
      <Morning races={races} />
    </main>
  );
}
