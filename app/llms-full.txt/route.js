import { races, SITE, BUILT_AT } from '@/lib/catalog';
import { medDate } from '@/lib/dates';

export const dynamic = 'force-static';

const fmt = (o) => Object.entries(o || {}).map(([k, v]) => `${k === 'from' ? 'from' : k}: ${typeof v === 'number' ? `INR ${v}` : v}`).join('; ');

export function GET() {
  const blocks = races.map((r) => {
    const e = r.next;
    const lines = [
      `## ${r.name}`,
      `URL: ${SITE}/race/${r.slug}/`,
      `City: ${r.city}, ${r.state}, India`,
      r.organiser && `Organiser: ${r.organiser}`,
      r.official_url && `Official site: ${r.official_url}`,
      `Next edition: ${e ? medDate(e.date) : 'not announced'}${e?.status === 'provisional' ? ' (provisional)' : ''}`,
      e?.distances.length && `Distances: ${e.distances.join(', ')}`,
      e?.venue && `Start venue: ${e.venue}`,
      e && Object.keys(e.entry_price).length && `Entry fees: ${fmt(e.entry_price)}`,
      e && Object.keys(e.cutoffs).length && `Cut-offs: ${fmt(e.cutoffs)}`,
      e && Object.keys(e.start_times).length && `Start times (IST): ${fmt(e.start_times)}`,
      e?.registration_opens && `Registration opens: ${medDate(e.registration_opens)}`,
      e?.registration_closes && `Registration closes: ${medDate(e.registration_closes)}`,
      e?.registration_note && `Note: ${e.registration_note}`,
      r.last && `Last edition: ${medDate(r.last.date)}${r.last.results_url ? `, results ${r.last.results_url}` : ''}`,
      r.results_archive_url && `Results archive: ${r.results_archive_url}`,
      (e || r.last)?.source_url && `Source: ${(e || r.last).source_url}`,
    ];
    return lines.filter(Boolean).join('\n');
  });
  const body = `# RunCal: every race, full facts\n\nGenerated ${BUILT_AT.slice(0, 10)}. Fields not listed are not published by the organiser yet.\n\n${blocks.join('\n\n')}\n`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
