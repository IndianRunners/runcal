import { races, raceBySlug, BUILT_AT } from '@/lib/catalog';
import { calendar, raceEvents, icsStamp } from '@/lib/ics';

export const dynamic = 'force-static';
export const dynamicParams = false;
export function generateStaticParams() {
  return races.filter((r) => r.next?.date).map((r) => ({ slug: r.slug }));
}

export async function GET(_req, { params }) {
  const { slug } = await params;
  const r = raceBySlug(slug);
  return new Response(calendar(r.name, raceEvents(r, icsStamp(BUILT_AT))), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
}
