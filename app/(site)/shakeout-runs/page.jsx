import Link from 'next/link';
import { upcoming } from '@/lib/catalog';
import { medDate } from '@/lib/dates';
import { shakeoutFrom } from '@/lib/runs';
import { ld } from '@/lib/seo';

export const metadata = {
  title: 'Shakeout runs in India: what they are, and how to join or host one',
  description: 'A shakeout run is a short, easy group run in the days before a race. See when shakeout runs open for India’s flagship marathons, join one, or host your own.',
  alternates: { canonical: '/shakeout-runs/' },
};

const FAQ = [
  ['What is a shakeout run?', 'A short, easy run in the days before a race, most often the morning before race day. It keeps the legs loose and settles the nerves. It is not a workout.'],
  ['How far is a shakeout run?', 'A few kilometres at a pace you can chat at. Most group shakeouts are around 5 km, with a walk option.'],
  ['When can I host a shakeout run on RunCal?', 'For flagship races: the big-city marquee races and the destination races runners travel for. Hosting opens two weeks before race day and stays open until race day.'],
  ['Who can join?', 'Anyone. Shakeout runs are open, so every runner going to the race can see the time and meeting point and join in one tap.'],
  ['How do I help without running?', 'Join as a volunteer. Hosts need people for water, photos, pacing a group and sweeping at the back.'],
];

export default function ShakeoutGuide() {
  const races = upcoming.filter((r) => r.next.date && r.flagship);
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld({
        '@context': 'https://schema.org', '@type': 'FAQPage',
        mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
      })} />
      <header className="page-head">
        <h1>Shakeout runs</h1>
        <p>A short, easy group run in the days before a race. Meet the people you will line up with.</p>
      </header>
      <div className="two" style={{ alignItems: 'start' }}>
        <section className="card card-pad prose">
          {FAQ.map(([q, a]) => <div key={q}><h2>{q}</h2><p>{a}</p></div>)}
          <div className="btn-row"><Link className="btn primary" href="/runs/?new=1">Host a run</Link><Link className="btn" href="/runs/">See open runs</Link></div>
        </section>
        <section className="card">
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Race</th><th>Race day</th><th>Shakeouts open</th></tr></thead>
              <tbody>
                {races.map((r) => (
                  <tr key={r.slug}>
                    <td><Link href={`/race/${r.slug}/`}>{r.name}</Link></td>
                    <td>{medDate(r.next.date)}</td>
                    <td>{medDate(shakeoutFrom(r.next.date))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </main>
  );
}
