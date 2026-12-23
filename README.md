<div align="center">

# RunCal

**India's running race calendar, and the road to the races on it.**

Find the races, say you are going, see your own training against the date, and let RunCal
write a line into your Strava runs.

**[runcal.link](https://runcal.link)**

[![Deploy](https://github.com/IndianRunners/runcal/actions/workflows/deploy.yml/badge.svg)](https://github.com/IndianRunners/runcal/actions/workflows/deploy.yml)
[![Database tests](https://github.com/IndianRunners/runcal/actions/workflows/db.yml/badge.svg)](https://github.com/IndianRunners/runcal/actions/workflows/db.yml)
[![Function tests](https://github.com/IndianRunners/runcal/actions/workflows/functions.yml/badge.svg)](https://github.com/IndianRunners/runcal/actions/workflows/functions.yml)

![The RunCal home page](docs/screenshot-desktop.png)

| Race page | Phone | Daily runs |
| :---: | :---: | :---: |
| ![A race page](docs/screenshot-race.png) | ![The calendar on a phone](docs/screenshot-phone.png) | ![Daily runs](docs/screenshot-runs.png) |

</div>

## What it does

| | |
| --- | --- |
| **Race calendar** | Indian races with dates, distances, start times, cut-offs, the registration window, fees and results. Flagship races first, then everything in your city. |
| **Race pages** | One page per race: a live countdown, every distance, the entry window, a finish-time calculator with even-pace splits, and the weather at start time on race morning. |
| **Who is going** | Say you are going to a race. Everyone sees how many runners are in and from which cities; names stay private. |
| **Road to this race** | On a race you are going to, a block built from your own Strava runs: days to go, runs logged since you added the race, total km, your longest run, your last run, and a week by week bar of your km. It reports what happened. No predicted finish, no training-plan advice. |
| **Strava** | Connect your own account to see your recent runs, tick off the race you ran, and let RunCal add its line to new runs. Your data is yours: no other runner can read it. |
| **Share cards** | Every race page and your own road to a race can be rendered as a share card, sized for a phone screenshot, carrying the race and the shape of the route. |
| **Runs** | Host an open group run in a minute: a template, a day, a meeting point. Others join in one tap or sign up as volunteers. Shakeout runs open on a race page two weeks before the race. |
| **Runner pages** | Choose a name and `runcal.link/@you` shows your races and the open runs you host. No page exists until you choose one. |
| **Reminders and calendar** | An email when entries open and 7, 3 and 1 day before they close. An `.ics` per race, one for the whole calendar, and a private feed of your own runs for Apple, Outlook or Google Calendar. |
| **For organisers** | Submit a race, claim a listing or send a correction. A person reviews each one. A two-line widget puts the calendar on a club site. |

## Strava, and exactly what it writes

Signing up or connecting asks Strava for `read`, `activity:read_all` and `activity:write`. Reading
is for your own runs page and the road to your race. Writing is only ever the following, and only
on your own activities.

**The block.** On a new run, RunCal appends a few lines to the end of the activity description:

```
🏃 24.5 km this week · 3 runs of 10K this month · 🔥 12-day streak
💬 "Quote." Author
↳ RunCal.link
```

One blank line separates it from the text above. With a race on the calendar the quote gives way
to the countdown at milestones, for example `🗓️ T-30 · Tata Mumbai Marathon`. Rides lead with
🚴 and walks with 🚶. A moment (a first half marathon, marathon or 100K ride, a century ride, a group
run, a longest run) becomes the activity's name while that is still Strava's default, such as
"Morning Run"; otherwise it is a 🏅 line in the block. A "first" is only claimed once the runner's
whole Strava history has been read: each sync reads one older page of 200 activities, keeping only
the numbers, until it reaches the first. With "names from the day" turned on (off by default), a
default-named activity with no moment is named from its own facts: weekday or fixed Indian holiday,
hour in India, distance, climbing, streak, or T-minus days to a race you are going to (`Sunday dawn 10K`,
`T-1 · 4K · Pune Half`). The pick comes from the activity id, so it never re-rolls.

**Swims, triathlon and duathlon.** Swims are a fourth kind beside runs, rides and walks, with a 🏊
line, firsts at 1.5K, 1.9K and 3.8K, and goals. Two things are off until the athlete ticks "I train
for triathlon or duathlon": a run that starts within 30 minutes of a ride ending is named
`Brick · 40K ride → 6K run` (or a duathlon session, with a run before the ride), and race pages show
a base, build, peak and taper timeline of the length they pick (12 to 24 weeks), filled with their
own hours per sport. Races can carry a discipline (`triathlon`, `duathlon`, `aquathlon`) and their
legs in `data/races.json`; the filter appears only when such a race exists.

**Training on the account page.** Hours per week by sport, each finished week marked build (110% or
more of the four before it) or lighter (70% or less); a race-pace goal (sub-25 5K to sub-4 marathon)
shown as the pace it needs next to the athlete's own recent paces, with no predicted time; shoes and
bikes with a kilometre limit per shoe, off until turned on, which asks Strava for `profile:read_all`;
and intervals.icu fitness and fatigue, linked with the athlete's own API key, kept server side. Your own text is never rewritten
or reordered. The block is replaced in place if it is already there, so a repeated event cannot
add a second copy, and an activity is never touched twice.

**The race-day name and tag.** A run on the date of a race you are going to is named after it,
`Tata Mumbai Marathon · 42.2K`, and marked a race (Strava's run type 1), but only if it still has Strava's
default name and is at least half the race distance. That happens once. If you rename the
activity afterwards, RunCal treats it as yours, records that, and never touches its name again.

**The two tags you set yourself.** On your runs page, each of your recent runs has a `For a cause`
and a `Competition` checkbox. Competition sets Strava's race type on that activity; For a cause stays on
RunCal, since Strava takes no free tags. Nothing is
inferred from a run: an easy day is not guessed to be recovery.

**The switches.** The block and the race-day name each have a switch on the account page, both on
by default and shown, with an example of the block, before anyone connects. Turning one off stops
future writes and leaves whatever is already written alone. The account page also shows what the
block looks like before you connect.

**How it reaches Strava.** A Strava push subscription posts every new activity to a Deno edge
function at `/strava/webhook/<secret>`; Strava does not sign its events, so the address is the
proof (`?action=subscribe&renew=1`, as an admin, replaces the subscription with a fresh secret). The event is acknowledged inside two seconds and the write happens
after it. Every event is also written to `strava_webhook_log` with the owner, the activity, whether
a connection was found, whether a race was found, and what the handler decided, so a write that did
not happen can be explained instead of guessed at.

## How it is built

Static on purpose. Every page is prerendered HTML built from one database read, so browsing never
touches the database. Signing in, going to a race, daily runs and Strava are the only things that do.

```mermaid
flowchart LR
  J[data/races.json] -->|seed| DB[(Supabase Postgres)]
  DB -->|calendar view, once per build| B[build-data.mjs]
  B --> N[Next.js static export]
  N --> V[Vercel CDN]
  V --> U((Runner))
  U -->|sign in, going, runs<br/>row level security| DB
  DB -->|pg_cron + pg_net| M[Reminder emails]
  S[Strava] -->|push event| F[Edge function /strava]
  F -->|description, name, tags| S
  F --> DB
```

- **Front end:** Next.js app router, statically exported (`output: 'export'`). One inlined
  stylesheet, no UI library. Phones get a tab bar and bottom sheets; dark mode follows the device.
- **Back end:** Supabase Postgres with row level security on every table. There is no application
  server. `supabase/README.md` is the guide to the schema and the calls.
- **Edge function:** one Deno function, `supabase/functions/strava`, serving the Strava OAuth
  round trip, the webhook, the runs sync and the two tags. `vercel.json` rewrites `/strava/`,
  `/auth/google/` and `/feed/:token/` to it, so the address bar stays on `runcal.link`.
- **Privacy by design:** counts are public, names are not, and one runner's Strava data is
  readable only by that runner. Row level security enforces it, not the UI.

## Where things are

```
app/            pages and routes (static export)
components/     calendar · race · runs · account · organisers · ui
lib/            dates, distances, the build-time catalogue, structured data, iCalendar
data/           races.json (the source for the seed), flagship.json, cities.json, sources.md
scripts/        build-data, seed-sql, db-deploy, geocode, sync-aims, vercel-config, indexnow, check-races
supabase/       migrations, functions, seed, and the backend guide
tests/          database tests: access rules, reminders, daily runs, Strava
```

## Run it

```bash
npm install
npm run dev      # http://localhost:3000, built from data/races.json if no database is set
```

With a local database (Docker): `supabase start`, `supabase db reset`, then copy `.env.example`
to `.env.local` and fill in the two public values from `supabase status`.

| Command | Does |
| --- | --- |
| `npm run build` | Reads the database once and writes the static site to `out/`. |
| `npm run test:unit` | Everything that needs no database. |
| `npm run test:db` | Access rules, reminders, daily runs and Strava against the local database. |
| `npm run seed:sql` | Regenerates `supabase/seed.sql` and `data/sources.md` from `data/races.json`. |
| `deno test --allow-all supabase/functions/strava/` | The edge function's own tests. |
| `node scripts/check-races.mjs` | Reports race data that needs a person to look at it: dates and open entries on official pages that RunCal lacks, races Sports Timing Solutions just timed, dead sites. The 8-hourly workflow adds `--issue` to keep the "Race watch" issue current and comment each new finding. Never edits a race. |
| `node scripts/sync-aims.mjs` | Reports AIMS races missing from the data. Writes nothing. |

### Environment variables

Names only. The two `NEXT_PUBLIC_` values are public by design, which is why they are the only
ones in `.env.production`.

| Variable | Used by | For |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | site | The Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | site | The publishable key. Row level security protects the data. |
| `RUNCAL_REQUIRE_DB` | site build | Fail the build if the database cannot be read. |
| `NEXT_PUBLIC_GOOGLE_VERIFICATION`, `NEXT_PUBLIC_BING_VERIFICATION`, `NEXT_PUBLIC_YANDEX_VERIFICATION` | site | Search console verification tokens, optional. |
| `SUPABASE_URL`, `SUPABASE_ANON_KEY` | edge function | The same project, from the function. |
| `SUPABASE_SERVICE_ROLE_KEY` or `SUPABASE_SECRET_KEYS` | edge function | Server-side writes. Never shipped to a browser. |
| `STRAVA_CLIENT_ID`, `STRAVA_CLIENT_SECRET`, `STRAVA_REDIRECT_URI` | edge function | The Strava API application. |
| `SITE_URL` | edge function | Absolute links back to the site. |
| `STRAVA_API_BASE` | edge function | Override for the Strava API host in tests. |

## Automation

| Workflow | When | Does |
| --- | --- | --- |
| Deploy | every merge to `main`, and after a database deploy | Builds the site and ships it to Vercel. |
| Database deploy | merges that touch migrations or the seed | Applies pending migrations, then loads the races. |
| Race update | every 8 hours | Checks the race data against its sources and reports what needs a look, rebuilds from the database, then pings IndexNow. |
| Checks | every pull request | Runs the tests that need no database, and builds the site. |
| Database tests | changes to `supabase/`, `tests/` or the race data | Runs every migration on a fresh database, then the access-rule tests. |
| Function tests | changes to `supabase/functions/` | Type-checks every function and tests the Strava one. |

The edge functions are deployed by hand: `supabase functions deploy strava --no-verify-jwt`, and
`supabase functions deploy result --no-verify-jwt` for the race receipt's result lookup.
JWT verification is off at the gateway because the webhook path authenticates with the Strava
subscription instead; every other action checks the caller's own session or the service key.

## The data

Every date and registration window comes from an organiser page or a named public listing, read on
14 December 2026. `data/sources.md` records the URL behind each value. *Date to be announced* means
the organiser has not published one, and a blank means nobody has published it. Nothing is estimated.

`node scripts/sync-aims.mjs` reads the AIMS calendar and reports Indian races missing from
`data/races.json` and dates that differ. It writes nothing: a person checks the organiser's page
first. World Athletics labels are the 2026 season's. The Athletics Federation of India's approved
list stops at 2022, so no race carries an AFI entry.

When a race moves, change the edition's `date` and add `"moved_from": "<old date>"` to it. The seed then
moves the existing row, so everyone going to it and following it moves with it, instead of leaving the
old date live as a second edition.

## Search and answer engines

`robots.txt`, `sitemap.xml`, `feed.xml`, `llms.txt` and `llms-full.txt` are generated at build.
Every dated race carries `SportsEvent` structured data with its own share image, list pages carry
`ItemList` and breadcrumbs, and pages have canonical URLs on `runcal.link`.

## Not built yet

- Reminder emails need a Resend key in the database vault; without it the daily job runs and sends
  nothing.
- Results are links to the timing partner, not tables of times.
- No organiser dashboard. Submissions are reviewed by hand.
- Daily runs export to your calendar; they do not read from it.
- No native app. The site installs to a phone's home screen.
- No media upload to Strava: the media endpoint is not generally available, so it is not attempted.
