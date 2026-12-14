import Link from 'next/link';
import { resultsArchive, races } from '@/lib/catalog';
import { medDate } from '@/lib/dates';
import Icon from '@/components/ui/Icon';

export const metadata = {
  title: 'Race results archive',
  description: 'Official results for past Indian running races, linked from the organiser or timing partner.',
  alternates: { canonical: '/results/' },
};

export default function ResultsPage() {
  const archives = races.filter((r) => r.results_archive_url);
  return (
    <main className="page page-narrow">
      <header className="page-head">
        <h1>Results archive</h1>
        <p>Official results for past editions, straight from the organiser or the timing partner.</p>
      </header>
      <section className="card" style={{ marginBottom: 16 }}>
        <table className="tbl dl-table">
          <thead><tr><th>Edition</th><th>Date</th><th className="act"></th></tr></thead>
          <tbody>
            {resultsArchive.map(({ race, ed }) => (
              <tr key={race.slug + ed.date}>
                <td><Link href={`/race/${race.slug}/`}>{race.name}</Link><small>{race.city}</small></td>
                <td>{medDate(ed.date)}</td>
                <td className="act">{(ed.results_url || race.results_archive_url) ? <a className="btn small" href={ed.results_url || race.results_archive_url} target="_blank" rel="noopener"><Icon name="trophy" size={14} />Results</a> : <span className="muted">Not published</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <h2 className="sec">Organiser results pages</h2>
      <section className="card">
        <table className="tbl dl-table">
          <tbody>
            {archives.map((r) => (
              <tr key={r.slug}>
                <td><Link href={`/race/${r.slug}/`}>{r.name}</Link><small>{r.city}</small></td>
                <td className="act"><a className="btn small" href={r.results_archive_url} target="_blank" rel="noopener"><Icon name="trophy" size={14} />All years</a></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </main>
  );
}
