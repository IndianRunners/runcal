# RunCal

A race calendar for India with the part race sites leave out: who is going.

Find a race, see how many people are going and how many of them are in your city, mark
yourself going, and put the date in your calendar. Race listings stop at a list of events.
Club pages stop at their own city. RunCal connects a national race to the people near you
who are running it.

**https://runcal.link**

![The RunCal calendar on a desktop browser](docs/home.png)

## What it does

- **The calendar.** Real Indian races with city, month and distance filters, soonest first,
  and the next three races kept at the top.
- **The people layer.** Every race shows who is going, split into the runners in your city
  and the ones elsewhere. Marking a race as going is one tap.
- **Add to calendar.** A real `.ics` file, so Google Calendar, Apple Calendar and Outlook all
  work without an account, an API key or an OAuth step.
- **Browse pages.** A page per race, per city and per distance, each with its own title,
  description and structured data, so "races in pune" has something to land on.

![A race page](docs/race-page.png)

## What is real, and what is empty

Every date in the calendar was checked against the organiser's own page or a race listing on
14 December 2026. `data/sources.md` records the URL behind every date. A race whose date is
not announced is listed as such, or left off the calendar, rather than guessed.

There is no invented content. No fake runners, no invented going counts, no sample
shakeouts. The people layer starts empty because it is empty, and the page says so instead
of filling the space with fixtures.

## How it is built

```
app/                routes: calendar, race page, city pages, distance pages
                    plus sitemap.xml, robots.txt and llms.txt generated at build
components/         client pieces: city picker, sign in, going button, people layer, .ics
lib/data.js         the races, and the two with no announced date yet
lib/site.js         canonical host, city and distance indexes for metadata and sitemaps
lib/supabase.js     the database client, null when the environment is not set
data/sources.md     provenance for every date
```

- **Next.js app router, statically exported.** Every page is prerendered HTML with the
  content in the markup, which is what makes it indexable and fast. Deployed on Vercel's
  free tier.
- **Supabase for the shared part.** Postgres in Mumbai, free tier. The `races`, `profiles`
  and `rsvps` tables have row level security on, a materialised view for the per-city going
  counts, and a view for the people on a race. Browsing works with no database call at all;
  only signing in and marking a race as going touch it.

### Run it locally

```bash
npm install
npm run dev      # http://localhost:3000
npm run build    # static export into out/
```

The database is optional. Without the two public environment values the site still builds and
browses; only signing in and the shared going counts need them.

```bash
# .env.local, both values are public and ship in the browser bundle
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
```

Sign-in is an emailed magic link, so a local run needs its own URL added to the allowed
redirect list of the Supabase project.

## Search and answer engines

- `sitemap.xml` and `robots.txt` are generated at build from the actual pages.
- `robots.txt` allows every crawler, including the answer-engine bots, and disallows nothing.
- `llms.txt` at the root is a plain index of the races, cities and distances.
- Race pages carry schema.org `Event` data with the date, place and organiser. There is no
  `offers` block because no entry price is confirmed for any race here, and an invented price
  in structured data is worse than none.
- Every page carries a canonical URL on `https://runcal.link`, so no other host can compete
  with it as a duplicate.

## Not built yet

- Google Calendar sync. The button downloads an `.ics` today; a connect step drops in beside it.
- Starting a shakeout. The race page carries the idea and says plainly that nobody has
  started one.
- Entry prices and registration links per race, and a photo for each race.
