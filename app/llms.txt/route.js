import { races } from '@/lib/data';
import { absolute, citiesIndex, distancesIndex, DATE_CHECKED } from '@/lib/site';
import { longDate } from '@/lib/format';

export const dynamic = 'force-static';

export function GET() {
  const body = [
    '# RunCal',
    '',
    '> A race calendar for India with the people layer: every race, who is going, who is in your city, and a calendar file for each one.',
    '',
    `Canonical host: ${absolute('/')}`,
    '',
    '## Races',
    ...races.map(
      (race) =>
        `- [${race.name}](${absolute(`/race/${race.slug}/`)}): ${longDate(race.date)}, ${race.city}, ${race.distances.join(', ')}`,
    ),
    '',
    '## Cities',
    ...citiesIndex().map(
      (city) => `- [${city.name}](${absolute(`/city/${city.slug}/`)}): ${city.count} ${city.count === 1 ? 'race' : 'races'}`,
    ),
    '',
    '## Distances',
    ...distancesIndex().map(
      (distance) => `- [${distance.name}](${absolute(`/distance/${distance.slug}/`)}): ${distance.races.length} races`,
    ),
    '',
    '## Notes',
    `- Every date links to the organiser page it was checked against, checked ${DATE_CHECKED}.`,
    '- Dates that are not confirmed by an organiser page are labelled provisional or left off the calendar rather than guessed.',
    '- Browsing needs no account. Signing in is only for marking a race as going.',
    '',
  ].join('\n');

  return new Response(body, {
    headers: { 'content-type': 'text/plain; charset=utf-8' },
  });
}
