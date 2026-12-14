// RSS of upcoming races, newest additions not needed: date order is what runners want.
import { upcoming, SITE, BUILT_AT } from '@/lib/catalog';
import { medDate } from '@/lib/dates';

export const dynamic = 'force-static';
const x = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export function GET() {
  const items = upcoming.map((r) => `<item><title>${x(`${r.name}, ${r.city}: ${medDate(r.next.date)}`)}</title><link>${SITE}/race/${r.slug}/</link><guid isPermaLink="false">${r.slug}-${r.next.date || 'tba'}</guid><description>${x([r.next.distances.join(', '), r.next.registration_closes && `Entries close ${medDate(r.next.registration_closes)}`].filter(Boolean).join('. '))}</description></item>`).join('');
  const body = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>RunCal: Indian races</title><link>${SITE}/</link><atom:link href="${SITE}/feed.xml" rel="self" type="application/rss+xml"/><description>Upcoming running races in India and their registration deadlines.</description><language>en-IN</language><lastBuildDate>${new Date(BUILT_AT).toUTCString()}</lastBuildDate>${items}</channel></rss>`;
  return new Response(body, { headers: { 'Content-Type': 'application/rss+xml; charset=utf-8' } });
}
