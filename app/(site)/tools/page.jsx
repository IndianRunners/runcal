import BestHour from '@/components/tools/BestHour';
import Match from '@/components/tools/Match';
import Lingo from '@/components/tools/Lingo';
import cities from '@/data/cities.json';
import groups from '@/data/lingo.json';
import { upcoming, row, slugify, BUILD_DAY, SITE } from '@/lib/catalog';
import { ld } from '@/lib/seo';

const words = groups.flatMap((g) => g.words);
const slug = Object.fromEntries(words.map((x) => [x.w, slugify(x.w)]));

export const metadata = {
  title: 'Best time to run today, races within reach and running terms',
  description: 'The best hour to run today in your Indian city by heat and air quality, the races you could train for in time, and running terms in plain English.',
  alternates: { canonical: '/tools/' },
};

const terms = {
  '@context': 'https://schema.org', '@type': 'DefinedTermSet', name: 'Running terms', url: `${SITE}/tools/#words`,
  hasDefinedTerm: words.map((x) => ({ '@type': 'DefinedTerm', name: x.w, description: x.m, url: `${SITE}/tools/#${slug[x.w]}` })),
};

export default function ToolsPage() {
  return (
    <main className="page page-narrow tools">
      <script type="application/ld+json" dangerouslySetInnerHTML={ld(terms)} />
      <header className="page-head">
        <h1>Your next run</h1>
        <p>It changes with the weather, the air and how far you have been running.</p>
      </header>
      <section id="now"><h2>Best hour to run</h2><BestHour cities={cities} /></section>
      <section id="reach"><h2>Races within your reach</h2><Match rows={upcoming.filter((r) => r.next.date).map(row)} buildDay={BUILD_DAY} /></section>
      <section id="words"><h2>Runner words</h2><Lingo groups={groups} slug={slug} /></section>
    </main>
  );
}
