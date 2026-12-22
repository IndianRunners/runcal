// Upcoming dated races, for the browser extension.
import { upcoming } from '@/lib/catalog';

export const dynamic = 'force-static';

export function GET() {
  return Response.json(upcoming.filter((r) => r.next.date).map((r) => ({
    slug: r.slug, name: r.name, city: r.city, date: r.next.date, provisional: r.next.status === 'provisional', distances: r.next.distances,
  })));
}
