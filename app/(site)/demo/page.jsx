import Link from 'next/link';
import { races } from '@/lib/catalog';
import { medDate } from '@/lib/dates';
import Icon from '@/components/ui/Icon';
import Num from '@/components/ui/Num';

// A public demo of the account dashboard, for showing what a signed-in runner
// sees without putting anyone's real activity on a page. Every name, race
// choice and number below is invented; the layout is the account page's own.
// It reads nothing from Supabase and needs no session.

export const metadata = {
  title: 'Dashboard demo (sample data)',
  description: 'A demo of the RunCal dashboard, with sample data. Every name and number on this page is made up.',
  robots: { index: false, follow: false },
};

const catalog = (slug) => races.find((r) => r.slug === slug) || null;

// Three sample picks: the real race names and dates, so the links work, with
// the runner's own choices invented.
const SAMPLE_RACES = [
  { slug: 'tata-mumbai-marathon', name: 'Tata Mumbai Marathon', city: 'Mumbai', distance: 'Half', reg: { label: 'Entries closed', kind: 'closed' } },
  { slug: 'punekar-half-marathon', name: 'Punekar Half Marathon', city: 'Pune', distance: 'Half', reg: { label: 'Closes 31 Jan', kind: 'closing' } },
  { slug: 'bajaj-pune-marathon', name: 'Bajaj Pune Marathon', city: 'Pune', distance: 'Full', reg: { label: 'Opens soon', kind: 'opens' } },
];

// Twelve sample training weeks, hours by sport, oldest first.
const WEEKS = [
  { run: 3.2, ride: 0 }, { run: 4.1, ride: 1.5 }, { run: 4.6, ride: 0 }, { run: 5.2, ride: 2.1 },
  { run: 2.9, ride: 0 }, { run: 5.6, ride: 0 }, { run: 6.1, ride: 1.8 }, { run: 6.4, ride: 0 },
  { run: 3.1, ride: 0 }, { run: 6.8, ride: 2.2 }, { run: 7.2, ride: 0 }, { run: 4.9, ride: 1.4 },
].map((w) => ({ ...w, total: w.run + w.ride }));
const LOAD = ['steady', 'build', 'steady', 'build', 'lighter', 'build', 'build', 'build', 'lighter', 'build', 'build', null];
const TOP = Math.max(...WEEKS.map((w) => w.total));

const FACTS = [
  ['This week', '38.2 km'],
  ['This month', '121 km'],
  ['This year', '1,284 km · 168 runs'],
  ['Streak', '4 weeks'],
  ['Longest this year', '32.2 km'],
  ['Best pace, 5K or more', '4:52 /km'],
];

export default function DemoPage() {
  return (
    <main className="page page-narrow">
      <p style={{
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8, margin: '0 0 16px',
        padding: '10px 12px', border: '1px dashed var(--line-2)', borderRadius: 'var(--radius-sm)',
        background: 'var(--surface)', color: 'var(--muted)', fontSize: 13,
      }}>
        <b style={{ color: 'var(--ink)' }}>Sample data</b>
        <span>A demo of the RunCal dashboard. The name, races and numbers here are made up.</span>
        <Link href="/account/" style={{ textDecoration: 'underline' }}>Open your own</Link>
      </p>

      <section className="hello" aria-label="Today">
        <h1><span aria-hidden="true">☀️</span> Good morning, Aarav</h1>
        <p className="hello-line">Day 6 is yours if you want it.</p>
        <div className="hello-tiles">
          <div className="hello-tile">
            <span>Today</span>
            <b>🏃 <Num value={12.4} digits={1} /> km</b>
            <small>on Strava</small>
          </div>
          <div className="hello-tile">
            <span>Streak</span>
            <b>🔥 <Num value={5} /> days</b>
            <small>4 weeks in a row</small>
          </div>
          <div className="hello-tile">
            <span>This week</span>
            <b><Num value={38.2} digits={1} /> <i>/ 45</i> km</b>
            <span className="hello-bar"><i style={{ width: '85%' }} /></span>
          </div>
          <div className="hello-tile">
            <span>Next race</span>
            <b><Num value={31} /> days</b>
            <small><Link href="/race/tata-mumbai-marathon/">Tata Mumbai Marathon</Link></small>
          </div>
        </div>
      </section>

      <header className="page-head">
        <h2>Your races</h2>
        <p className="muted">Going to or following. Bell on keeps a race here, so no email is sent.</p>
      </header>
      <section className="card" style={{ marginBottom: 16 }}>
        <table className="tbl dl-table my-races">
          <thead>
            <tr><th>Race</th><th>Registration</th><th>Race day</th><th className="act"></th></tr>
          </thead>
          <tbody>
            {SAMPLE_RACES.map((s) => {
              const r = catalog(s.slug);
              const date = r?.next?.date || null;
              return (
                <tr key={s.slug}>
                  <td>
                    <Link href={`/race/${s.slug}/`}>{r?.name || s.name}</Link>
                    <small>{r?.city || s.city} · <span className="going-n">Going {s.distance}</span></small>
                  </td>
                  <td><span className={`reg reg-${s.reg.kind}`}>{s.reg.label}</span></td>
                  <td>{date ? medDate(date) : <span className="muted">Date not announced</span>}</td>
                  <td className="act"><Icon name="bell" /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="weeks-title">
        <h2 id="weeks-title">Training weeks</h2>
        <p className="train-now">
          This week so far: <span>🏃 4.9 h</span><span>🚴 1.4 h</span>
        </p>
        <div className="road-bars train-bars" role="img" aria-label="Sample: hours each week by sport, last 12 weeks">
          {WEEKS.map((w, i) => (
            <span key={i} className="road-bar" data-load={LOAD[i] || undefined}>
              <span className="stack" style={{ height: `${Math.max(2, (w.total / TOP) * 100)}%` }}>
                <i data-k="run" style={{ height: `${(w.run / w.total) * 100}%` }} />
                {w.ride > 0 && <i data-k="ride" style={{ height: `${(w.ride / w.total) * 100}%` }} />}
              </span>
            </span>
          ))}
        </div>
        <p className="road-note muted">
          <span className="train-key"><span><i data-k="run" />Run</span><span><i data-k="ride" />Bike</span></span>
          Hours each week. A dot marks a build week or a lighter one.
        </p>
      </section>

      <section className="card card-pad" style={{ marginBottom: 16 }} aria-labelledby="running-title">
        <h2 id="running-title">Your running</h2>
        <dl className="road-facts" style={{ margin: '10px 0 0' }}>
          {FACTS.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
      </section>
    </main>
  );
}
