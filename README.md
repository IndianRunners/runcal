<div align="center">

# RunCal

**See who's running. Go together.**

India's running race calendar. Say you're going to a race, host a run others can join,
and share your whole season as one link.

**[runcal.link](https://runcal.link)**

[![Deploy](https://github.com/IndianRunners/runcal/actions/workflows/deploy.yml/badge.svg)](https://github.com/IndianRunners/runcal/actions/workflows/deploy.yml)
[![Database tests](https://github.com/IndianRunners/runcal/actions/workflows/db.yml/badge.svg)](https://github.com/IndianRunners/runcal/actions/workflows/db.yml)
[![Function tests](https://github.com/IndianRunners/runcal/actions/workflows/functions.yml/badge.svg)](https://github.com/IndianRunners/runcal/actions/workflows/functions.yml)
![Next.js 15](https://img.shields.io/badge/Next.js-15-black)
![Supabase](https://img.shields.io/badge/Supabase-Postgres-3ecf8e)

![The RunCal home page](docs/screenshot-desktop.png)

| Race page | Phone | Daily runs |
| :---: | :---: | :---: |
| ![A race page](docs/screenshot-race.png) | ![The calendar on a phone](docs/screenshot-phone.png) | ![Daily runs](docs/screenshot-runs.png) |

</div>

## What it does

| | |
| --- | --- |
| **Flagship races** | The home page lists the marquee races of the tier-1 cities and the destination races runners travel for, picked in `data/flagship.json`. *In your city* lists every race where you live. |
| **Who is going** | Say you're going to a race. Everyone sees how many runners are in and from which cities; names stay private. |
| **Runs** | Host an open group run in a minute: pick a template, a day and a meeting point. Others join in one tap or sign up as volunteers. Open runs are hosted in eight big cities; your own runs stay private. |
| **Shakeout runs** | Two weeks before a race, its page opens for shakeout runs. The form arrives filled in; the host adds a meeting spot and sends the ready-made invite on WhatsApp. |
| **Runner pages** | Pick a name and `runcal.link/@you` shows your races and the open runs you host. No page exists until you choose one. |
| **Race pages** | Date, distances, start times, cut-offs, the registration window, a live countdown, results, and a finish-time calculator with even-pace splits. |
| **Race morning** | Temperature, humidity, sunrise and air quality at start time: the forecast inside two weeks, the same date a year earlier before that. |
| **Reminders** | Tap the bell and get an email when entries open and 7, 3 and 1 day before they close. |
| **Calendar sync** | An `.ics` per race, one for the whole calendar, and a private feed of your own runs for Apple, Outlook or Google Calendar. |
| **Strava** | Connect an account to see your own recent runs and tick off the race you ran. Shown to you only. |
| **Find anything** | `/` or `Ctrl/⌘ K` jumps to a race, city or distance. Landing pages per city, distance and month. |
| **For organisers** | Submit a race, claim a listing or send a correction; a person reviews each one. A two-line widget puts the calendar on a club site. |

## How it is built

Static on purpose. Every page is prerendered HTML built from one database read, so browsing
never touches the database. Signing in, going to a race and daily runs are the only things
that do.

```mermaid
flowchart LR
  J[data/races.json] -->|seed| DB[(Supabase Postgres<br/>Mumbai)]
  DB -->|calendar view, once per build| B[build-data.mjs]
  B --> N[Next.js static export]
  N --> V[Vercel CDN]
  V --> U((Runner))
  U -->|sign in, going, runs<br/>row level security| DB
  DB -->|pg_cron + pg_net| M[Reminder emails]
```

- **Front end:** Next.js app router, statically exported. One inlined stylesheet, no UI
  library. Phones get a tab bar and bottom sheets; dark mode follows the device.
- **Back end:** Supabase Postgres with row level security on every table. There is no
  application server. `supabase/README.md` is the guide to the schema and the calls.
- **Privacy by design:** counts are public, names are not.

## Where things are

```
app/            pages and routes (static export)
components/     calendar · race · runs · account · organisers · ui
lib/            dates, distances, the build-time catalogue, structured data, iCalendar
data/           races.json (the source for the seed), flagship.json, cities.json, sources.md
scripts/        build-data, seed-sql, db-deploy, geocode, sync-aims, vercel-config, indexnow
supabase/       migrations, functions, seed, and the backend guide
tests/          database tests: access rules, reminders, daily runs, Strava
```

## Automation

| Workflow | When | Does |
| --- | --- | --- |
| Deploy | every merge to `main`, and after a database deploy | Builds the site and ships it to Vercel. |
| Database deploy | merges that touch migrations or the seed | Applies pending migrations, then loads the races. |
| Race update | Every 8 hours | Checks the race data against its sources and reports what needs a look, rebuilds from the database, then pings IndexNow. |
| Database tests | changes to `supabase/`, `tests/` or the race data | Runs every migration on a fresh database, then the access-rule tests. |
| Function tests | changes to `supabase/functions/` | Tests the Strava function against a stub. |
| keep-warm | every three days | One small read so the database is not paused. |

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

| Command | Does |
| --- | --- |
| `npm run build` | Reads the database once and writes the static site to `out/`. |
| `npm run test:db` | Access rules, reminders, daily runs and Strava against the local database. |
| `npm run seed:sql` | Regenerates `supabase/seed.sql` and `data/sources.md` from `data/races.json`. |
| `node scripts/geocode.mjs` | Looks up coordinates for new race cities. |
| `node scripts/sync-aims.mjs` | Reports AIMS races missing from the data. Writes nothing. |

## Search and answer engines

`robots.txt`, `sitemap.xml`, `feed.xml`, `llms.txt` and `llms-full.txt` are generated at build.
Every dated race carries `SportsEvent` structured data with its own share image, list pages
carry `ItemList` and breadcrumbs, and pages have canonical URLs on `runcal.link`.

## Not built yet

- Reminder emails need a Resend key in the database vault; without it the daily job runs and
  sends nothing.
- Results are links to the timing partner, not tables of times.
- No organiser dashboard. Submissions are reviewed by hand.
- Daily runs export to your calendar; they do not read from it.
- No native app. The site installs to a phone's home screen.
