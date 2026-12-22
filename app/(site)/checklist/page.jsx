import Link from 'next/link';
import CheckFinder from '@/components/race/CheckFinder';
import { checklist, Findings } from '@/components/race/Checklist';
import { upcoming, undated } from '@/lib/catalog';
import { medDate } from '@/lib/dates';

const title = 'Race checklist: is the marathon certified, are roads closed, is there water?';
const description = 'Tap a race in India to see what it has published: course certification, road closures, police, water stations, medical help, route map and more, each with its source.';
export const metadata = {
  title, description, alternates: { canonical: '/checklist/' },
  openGraph: { title, description, url: '/checklist/', siteName: 'RunCal', locale: 'en_IN', type: 'website' },
};

export default function ChecklistPage() {
  const rows = [...upcoming, ...undated].map((r) => {
    const show = r.next || r.last;
    const { yes, no } = checklist(r, show);
    return {
      slug: r.slug, name: r.name, city: r.city, when: r.next?.date ? medDate(r.next.date) : 'Next date not announced', found: yes.length, of: yes.length + no.length, live: yes.some((x) => x.key === 'tracking'),
      body: <><Findings r={r} show={show} /><p className="src"><Link href={`/race/${r.slug}/`}>Open the race page</Link></p></>,
    };
  });
  return (
    <main className="page">
      <header className="page-head">
        <h1>Check a race</h1>
        <p>Certified course, closed roads, water, medical help. Tap a race to see what it has published, with the source.</p>
      </header>
      <CheckFinder rows={rows} />
    </main>
  );
}
