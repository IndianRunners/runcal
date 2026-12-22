// What a well-run race publishes, and where this one says so. Every tick links to
// the page it was read on (data/race-checks.json); the rest is listed as not found, never as missing.
import checks from '@/data/race-checks.json';
import { SITE } from '@/lib/catalog';
import Icon from '@/components/ui/Icon';

const ITEMS = [
  ['certified', 'Certification', 'Is the course measured and certified?'],
  // No race publishes its permission so far; police on the route is a different fact.
  ['permission', 'Police and city permission', 'Do you have police and city permission?'],
  ['police', 'Police on race day', 'Will police be on the route?'],
  ['roads', 'Road closures', 'Which roads are closed to traffic, and when?'],
  ['water', 'Water stations', 'How often is there water?'],
  ['medical', 'Medical help', 'Where are the ambulances and medical points?'],
  ['route', 'Route map', 'Where is the route map?'],
  ['cutoff', 'Cut-off times', 'What are the cut-off times?'],
  ['timing', 'Timing', 'Who times the race?'],
  ['tracking', 'Live tracking', 'Can family follow a runner live?'],
  ['insurance', 'Runner insurance', 'Are runners insured?'],
];

export function checklist(r, show) {
  const found = checks[r.slug] || {};
  const link = (s) => /https?:\/\/[^\s"”]+/.exec(s || '')?.[0] || show?.source_url;
  const cuts = Object.entries(show?.cutoffs || {});
  const own = {
    certified: found.course || (r.certified.length && { note: `Listed by ${r.certified.map((c) => c.body + (c.label ? ` (${c.label})` : '')).join(' and ')}`, url: r.certified[0].source_url }),
    cutoff: cuts.length && { note: cuts.map(([d, t]) => `${d} in ${t}`).join(', '), url: link(r.sources?.cutoffs) },
    timing: r.timing_partner && { note: `Timed by ${r.timing_partner}`, url: link(r.sources?.timing) },
  };
  const year = Number((show?.date || '').slice(0, 4)) || null;
  const all = ITEMS.map(([key, label, ask]) => {
    const c = own[key] || found[key];
    return { key, label, ask, ...c, ok: Boolean(c), old: c?.edition && c.edition !== year ? c.edition : null };
  });
  return { yes: all.filter((x) => x.ok), no: all.filter((x) => !x.ok) };
}

// The found lines, then what to ask. Used on the race page and on /checklist/.
export function Findings({ r, show }) {
  const { yes, no } = checklist(r, show);
  const ask = `Hi, I’m planning to run ${r.name}. Could you tell me:\n${no.map((x) => `• ${x.ask}`).join('\n')}\n\n${SITE}/race/${r.slug}/`;
  return (
    <>
      {yes.length > 0 && (
        <ul>
          {yes.map((x) => (
            <li key={x.key} className={x.warn ? 'warn' : undefined}>
              <Icon name={x.warn ? 'x' : 'check'} size={16} />
              <span><b>{x.label}</b><a href={x.url} target="_blank" rel="noopener noreferrer">{x.note}{x.old ? ` (${x.old} race)` : ''}</a></span>
            </li>
          ))}
        </ul>
      )}
      {no.length > 0 && (
        <div className="checklist-ask">
          <p><b>We could not find:</b> {no.map((x) => x.label.toLowerCase()).join(', ')}. It may still be in place, so ask before you enter.</p>
          <a className="btn small" href={`https://wa.me/?text=${encodeURIComponent(ask)}`} target="_blank" rel="noopener noreferrer"><Icon name="chat" size={14} />Ask the organiser</a>
        </div>
      )}
    </>
  );
}

export default function Checklist({ r, show }) {
  return (
    <section className="card card-pad checklist">
      <h2>Race checklist</h2>
      <p className="muted small">What we found published about this race. Tap a line for its source.</p>
      <Findings r={r} show={show} />
    </section>
  );
}
