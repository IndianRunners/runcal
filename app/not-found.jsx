import Link from 'next/link';
import Pup from '@/components/ui/Pup';
export default function NotFound() {
  return (
    <main className="page page-narrow">
      <section className="card card-pad" style={{ display: 'grid', gap: 10 }}>
        <div style={{ width: 170 }}><Pup mood="asleep" /></div>
        <h1 style={{ fontSize: 22 }}>That page is not here</h1>
        <p className="muted">The race may have moved to a new address.</p>
        <div><Link className="btn" href="/">Back to the calendar</Link></div>
      </section>
    </main>
  );
}
