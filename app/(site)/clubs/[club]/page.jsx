import Link from 'next/link';
import Runs from '@/components/runs/Runs';
import { RaceRow } from '@/components/calendar/Calendar';
import { upcoming, row, BUILD_DAY } from '@/lib/catalog';
import { crumbs, ld } from '@/lib/seo';
import { runRaces } from '../../runs/page';
import CLUBS from '@/data/clubs.json';

export const dynamicParams = false;
export const generateStaticParams = () => CLUBS.map((c) => ({ club: c.slug }));
const find = async (params) => { const { club } = await params; return CLUBS.find((c) => c.slug === club); };

export async function generateMetadata({ params }) {
  const c = await find(params), what = c.kind === 'ride' ? 'rides' : 'runs';
  return {
    title: `${c.name}: group ${what} in ${c.city}`,
    description: `Open group ${what} hosted for ${c.name} in ${c.city}. See the time and meeting point, join in one tap, or host one.`,
    alternates: { canonical: `/clubs/${c.slug}/` },
  };
}

export default async function ClubPage({ params }) {
  const c = await find(params);
  const races = c.kind === 'run' ? upcoming.filter((r) => r.city === c.city) : [];
  return (
    <main className="page">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(crumbs([['Calendar', '/'], ['Runs', '/runs/'], [c.name, `/clubs/${c.slug}/`]]))} />
      <nav className="crumbs" aria-label="Breadcrumb"><Link href="/runs/">Runs</Link><span>/</span><span>{c.name}</span></nav>
      <header className="page-head">
        <h1>{c.name}</h1>
        <p>{c.about}</p>
        <p><a className="btn" href={c.join} target="_blank" rel="noopener">Join the club</a></p>
      </header>
      <Runs races={runRaces()} fixedCity={c.city} club={c} />
      {races.length > 0 && (
        <section className="card cal static" style={{ marginTop: 16 }}>
          <h2 className="month-head">Races in {c.city}</h2>
          <div className="list">{races.map((x) => <RaceRow key={x.slug} r={row(x)} buildDay={BUILD_DAY} showCity={false} />)}</div>
        </section>
      )}
      <nav className="browse" aria-label="Other clubs">
        <h2>Also in {c.city}</h2>
        <p>{CLUBS.filter((x) => x !== c && x.city === c.city).map((x) => <Link key={x.slug} href={`/clubs/${x.slug}/`}>{x.name}</Link>)}<Link href="/runs/pune/">All runs in {c.city}</Link></p>
      </nav>
    </main>
  );
}
