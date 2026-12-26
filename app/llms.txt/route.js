// llms.txt: a plain map of the site for AI assistants (https://llmstxt.org).
import { upcoming, cities, distances, months, states, SITE, BUILT_AT } from '@/lib/catalog';
import { medDate } from '@/lib/dates';

export const dynamic = 'force-static';

export function GET() {
  const body = `# RunCal

> RunCal is a calendar of running races in India: marathons, half marathons, 10Ks, 5Ks and ultras, with race dates, distances, cut-offs and registration open and close dates. Runners say they are going to a race and see how many others are, host open group runs others can join, share their season at one link, and follow a race to keep it on their list. Every value is read from the organiser or a named public source; unknown values are left blank, never estimated.

Updated ${BUILT_AT.slice(0, 10)}. Full facts for every race: ${SITE}/llms-full.txt

## Key pages
- [Race calendar](${SITE}/): the flagship races by date
- [All races](${SITE}/races/): every race on one calendar, by month, city and distance
- [This weekend](${SITE}/weekend/): races this Saturday and Sunday
- [Your next run](${SITE}/tools/): the best hour to run in an Indian city by heat, air, rain and light, races a runner could build up to, and running terms explained
- [RunCal explained](${SITE}/about/): how the calendar, group runs and the Strava dashboard work, and how to use them
- [Daily runs](${SITE}/runs/): open group runs runners host, and a personal run planner
- [Race checklist](${SITE}/checklist/): what each race has published on certification, road closures, water and medical help, with sources
- [Certified races](${SITE}/certified/): races listed by AIMS or World Athletics
- [Compare races](${SITE}/compare/): two or three races side by side
- [Shakeout runs](${SITE}/shakeout-runs/): what a shakeout run is, and when hosting opens for each race
- [Calendar feed (.ics)](${SITE}/calendar.ics): subscribe in any calendar app

## Upcoming races
${upcoming.map((r) => `- [${r.name}](${SITE}/race/${r.slug}/): ${medDate(r.next.date)}, ${r.city}${r.next.distances.length ? `, ${r.next.distances.join(' / ')}` : ''}`).join('\n')}

## Races by city
${cities.filter((c) => c.count).map((c) => `- [${c.name}](${SITE}/city/${c.slug}/)`).join('\n')}

## Races by state
${states.map((s) => `- [${s.name}](${SITE}/state/${s.slug}/)`).join('\n')}

## Races by distance
${distances.filter((d) => d.count).map((d) => `- [${d.title}](${SITE}/distance/${d.slug}/)`).join('\n')}

## Races by month
${months.map((m) => `- [${m.name}](${SITE}/month/${m.slug}/)`).join('\n')}
`;
  return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
}
