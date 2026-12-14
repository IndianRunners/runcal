# RunCal

See who's running which Indian race, say you're going, host a run others can join, and share your season as one link. **[runcal.link](https://runcal.link)**

[![Database tests](https://github.com/IndianRunners/runcal/actions/workflows/db.yml/badge.svg)](https://github.com/IndianRunners/runcal/actions/workflows/db.yml)
[![MIT licence](https://img.shields.io/badge/licence-MIT-black)](LICENSE)

![The RunCal calendar](docs/screenshot-desktop.png)

| Race page | Phone | Daily runs |
| --- | --- | --- |
| ![A race page](docs/screenshot-race.png) | ![The calendar on a phone](docs/screenshot-phone.png) | ![Daily runs](docs/screenshot-runs.png) |

## What it does

- **Calendar.** The home page opens on flagship races: those with an AIMS-measured course or a
  World Athletics label. *Near you* lists every race in your city and remembers the city. Each
  race shows how many runners are going. Distance and "entries open" filters.
  Races with no announced date sit at the end as *date to be announced*, never at the top.
- **Race pages.** Date, distances, start times, cut-offs, the registration window, a live
  countdown, last edition's results, the organiser's link, and how many runners are going from
  each city. A finish-time calculator sets your pace against the published cut-offs, with
  even-pace splits. A race-morning card shows temperature, humidity, sunrise and air quality at
  start time: the forecast inside two weeks, the same date a year earlier before that
  (Open-Meteo). One-tap WhatsApp share.
  `SportsEvent` structured data on every dated race.
- **Daily runs.** Plan your own runs, private by default. Open one and it becomes a group run
  others can find, join and share: time, public meeting point, distance, pace, weekly repeat.
  Joiners see first names; everyone else sees a count. A private calendar link keeps Apple,
  Outlook or Google Calendar in step with your runs.
- **Runner pages.** Pick a page name and `runcal.link/@you` shows the races you are going to
  and the open runs you host, so friends can join. No page exists until you choose a name.
- **Reminders.** Tap the bell on a race and get an email when entries open and 7, 3 and 1 day
  before they close. One click to unsubscribe.
- **Quick search.** Press `/` or `Ctrl/⌘ K` to jump to a race, city or distance.
- **Add to calendar.** An `.ics` per race and one for the whole calendar.
- **Add a race.** Anyone can submit a race, claim a listing or send a correction. Everything
  goes to a review queue before it appears.
- **Widget.** Two lines of HTML put the calendar on a club site, with a backlink. `/embed/`.
- **Results.** A linked archive of past editions.

## How it is built

Static on purpose. `scripts/build-data.mjs` reads the `calendar` view from Supabase once at
build time, and every page is prerendered HTML, so browsing never touches the database. Sign-in,
following a race, marking yourself going and daily runs are the only things that do. The
stylesheet is inlined in each page, phones get a tab bar and bottom sheets, and dark mode follows
the device.

- Next.js app router, statically exported, on Vercel.
- Supabase Postgres in Mumbai (`ap-south-1`): Auth, row level security, `pg_cron`
  and `pg_net` for the reminder emails.

| Table | Holds |
| --- | --- |
| `races` | name, city, state, organiser, official link, certifications |
| `race_editions` | date (null when TBA), distances, cut-offs, registration window, results |
| `profiles` | display name, city, visibility |
| `rsvps` | who is going, to which edition and distance |
| `follows` | who wants deadline emails for which race |
| `edition_city_counts` | going counts per city, kept exact by triggers |
| `submissions` | submitted races, claims and corrections, awaiting review |
| `deadline_notices` | which reminders have gone out, so nobody gets one twice |
| `runs` | a run: time, place, distance, pace, weekly repeat, private or open |
| `run_joins` | who joined an open run |
| `calendar_tokens` | each runner's private calendar link |

`calendar` is a view over races and editions. RLS is on every table: counts are public, names
are not. Migrations are in `supabase/migrations/`; after pulling new ones run `supabase db push`,
then `supabase/seed.sql`, then redeploy.

## Where things are

```
app/            pages and routes (static export)
components/     calendar · race · runs · account · organisers · ui
lib/            dates, distances, the build-time catalogue, structured data, iCalendar
data/           races.json, the checked-in source for the seed, and sources.md
scripts/        build-data, seed-sql, sync-aims, vercel-config, indexnow
supabase/       migrations, seed and a guide to the backend (supabase/README.md)
tests/          database tests: access rules, reminders, daily runs
```

## The data

Every date and registration window comes from an organiser page or a named public listing,
read on 14 December 2026. `data/sources.md` records the URL behind each value. *Date to be
announced* means the organiser has not published one, and a blank means nobody has published it.
Nothing is estimated.

`node scripts/sync-aims.mjs` reads the AIMS calendar and reports Indian races missing from
`data/races.json` and dates that differ. It writes nothing: a person checks the organiser's page
first. World Athletics labels are the 2026 season's. The Athletics Federation of India's approved
list stops at 2022, so no race carries an AFI entry.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000, built from data/races.json if no database is set
```

With a local database (Docker): `supabase start`, `supabase db reset`, then copy `.env.example`
to `.env.local` and fill in the two public values from `supabase status`.

`npm run test:db` runs the row level security, reminder and daily-runs tests against it.

`npm run seed:sql` regenerates `supabase/seed.sql` and `data/sources.md` from `data/races.json`.

## Search and answer engines

`robots.txt`, `sitemap.xml`, `feed.xml`, `llms.txt` and `llms-full.txt` are all generated at
build, pages carry canonical URLs on `runcal.link`, and the AI assistants that cite sources are
named in `robots.txt` so nothing is ambiguous.

## Not built yet

- Reminder emails need a Resend key in the database vault; without it the daily job runs and
  sends nothing.
- Results are links to the timing partner, not tables of times.
- No organiser dashboard. Submissions are reviewed by hand.
- Daily runs export to your calendar; they do not read from it, and there is no two-way Google
  Calendar sync.
- No native app. The site installs to a phone's home screen.

Corrections and new races are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md).

MIT licence.
