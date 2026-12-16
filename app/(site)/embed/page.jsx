import { cities } from '@/lib/catalog';
import EmbedPreview from '@/components/calendar/EmbedPreview';

export const metadata = {
  title: 'Embed the race calendar on your site',
  description: 'Show upcoming Indian races, filtered by city or distance, on your club or blog site.',
  alternates: { canonical: '/embed/' },
};

const snippet = `<div data-runcal data-city="pune" data-limit="8"></div>
<script src="https://runcal.link/widget.js" async></script>`;

export default function EmbedPage() {
  return (
    <main className="page">
      <header className="page-head">
        <h1>Put the calendar on your site</h1>
        <p>For clubs, coaches and blogs. Paste two lines; the list updates itself every day with dates and registration status.</p>
      </header>
      <div className="race">
        <div className="race-main">
          <section className="card card-pad" style={{ display: 'grid', gap: 12 }}>
            <h2>Code</h2>
            <pre className="code">{snippet}</pre>
            <dl className="kv">
              <dt>data-city</dt><dd>{cities.filter((c) => c.count).slice(0, 8).map((c) => c.slug).join(', ')}…</dd>
              <dt>data-distance</dt><dd>marathon, half-marathon, 10k, 5k, ultra</dd>
              <dt>data-limit</dt><dd>1 to 30 races, default 8</dd>
            </dl>
          </section>
        </div>
        <aside className="side">
          <section className="card card-pad">
            <h2>Preview</h2>
            <EmbedPreview src="/widget/?city=pune&limit=5" rows={5} />
          </section>
        </aside>
      </div>
    </main>
  );
}
