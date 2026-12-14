# RunCal

Every Indian race, and the day entries close. **[runcal.link](https://runcal.link)**

![The RunCal calendar](docs/screenshot-desktop.png)

## What it does

- **Calendar.** Search, city and distance filters, an "entries open" filter, and a closing-soon
  rail. Races with no announced date sit at the end as *date to be announced*, never at the top.
- **Race pages.** Date, distances, fee, start times, cut-offs, the registration window with a
  countdown, last edition's results, the organiser's link, and how many runners are going from
  each city. `SportsEvent` structured data on every dated race.
- **Deadline reminders.** Follow a race and get an email when entries open and 7, 3 and 1 day
  before they close. One click to unsubscribe.
- **Add to calendar.** An `.ics` per race and one for the whole calendar.
- **Add a race.** Anyone can submit a race, claim a listing or send a correction. Everything
  goes to a review queue before it appears.
- **Widget.** Two lines of HTML put the calendar on a club site, with a backlink. `/embed/`.
- **Results.** A linked archive of past editions.

## How it is built

Static on purpose. `scripts/build-data.mjs` reads the `calendar` view from Supabase once at
build time, and every page is prerendered HTML, so browsing never touches the database. Sign-in,
following a race and marking yourself going are the only things that do.

- Next.js app router, statically exported, on Vercel's free tier.
- Supabase Postgres in Mumbai (`ap-south-1`), free tier: Auth, row level security, `pg_cron`
  and `pg_net` for the reminder emails.

| Table | Holds |
| --- | --- |
| `races` | name, city, state, organiser, official link |
| `race_editions` | date (null when TBA), distances, fees, cut-offs, registration window, results |
| `profiles` | display name, city, visibility |
| `rsvps` | who is going, to which edition and distance |
| `follows` | who wants deadline emails for which race |
| `edition_city_counts` | going counts per city, kept exact by triggers |
| `submissions` | submitted races, claims and corrections, awaiting review |
| `deadline_notices` | which reminders have gone out, so nobody gets one twice |

`calendar` is a view over races and editions. RLS is on every table: counts are public, names
are not. Migrations are in `supabase/migrations/`.

## The data

Every date, fee and registration window comes from an organiser page or a named public listing,
read on 14 December 2026. `data/sources.md` records the URL behind each value. *Date to be
announced* means the organiser has not published one, and a blank means nobody has published it.
Nothing is estimated.

## Run it

```bash
npm install
npm run dev      # http://localhost:3000, built from data/races.json if no database is set
```

With a local database (Docker): `supabase start`, `supabase db reset`, then copy `.env.example`
to `.env.local` and fill in the two public values from `supabase status`.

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
- No native app.

MIT licence.
