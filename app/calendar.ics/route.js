// Subscribe-able feed of every upcoming race and its closing date.
import { upcoming, BUILT_AT } from '@/lib/catalog';
import { calendar, raceEvents, icsStamp } from '@/lib/ics';

export const dynamic = 'force-static';

export function GET() {
  const stamp = icsStamp(BUILT_AT);
  return new Response(calendar('RunCal: Indian races', upcoming.flatMap((r) => raceEvents(r, stamp))), {
    headers: { 'Content-Type': 'text/calendar; charset=utf-8' },
  });
}
