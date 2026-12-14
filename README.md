# RunCal

India's certified road races in one calendar, every local race in your city, and a planner for your daily runs.

**Live: [runcal.link](https://runcal.link)**

![RunCal calendar on desktop](docs/screenshot-desktop.png)

| Race page | Phone | Daily runs |
| --- | --- | --- |
| ![Race page](docs/screenshot-race.png) | ![Calendar on a phone](docs/screenshot-phone.png) | ![Daily runs](docs/screenshot-runs.png) |

## What is in it

- **Calendar.** The home page opens on flagship races: those with an AIMS-measured course or
  a World Athletics label, each badge linking to the listing it was read from. "Near you"
  shows every race in your city, big and small; the city is remembered on the device. Search,
  distance and "entries open" filters, a month strip, and races without a date last.
- **Race pages.** Date, distances, fee per distance, start times, cut-offs, registration
  window, a live countdown, directions, results, the official link, and how many runners are
  going from each city. A finish-time calculator sets your pace against the race's distances
  and published cut-offs. `SportsEvent` structured data on every dated race.
- **Daily runs.** Plan your own runs, private by default. Open one and it becomes a group run
  others can find, join and share: time, public meeting point, distance, pace, weekly repeat,
  an optional cap. People who join see first names; everyone else sees a count. Each runner
  gets a private calendar link (Apple, Outlook, Google) that stays in step with their runs.
- **Reminders.** Tap the bell on a race and RunCal emails you the day registration opens and
  7, 3 and 1 day before it closes. Sign-in is a one-time email link or Google.
- **Quick search.** Press `/` or `Ctrl/⌘ K` anywhere to jump to a race, city or distance.
- **Organisers.** Anyone can submit a race, claim a listing or send a correction. Everything
  goes to a review queue at `/admin/`; an approved claim gives the race a verified badge.
- **Add to calendar.** `/race/<slug>/calendar.ics` per race, `/calendar.ics` for everything.
- **Widget.** Two lines of HTML put the calendar on a club site, with a backlink. See `/embed/`.
- **Every device.** Tab bar and bottom sheets on phones, safe areas on notched screens, dark
  mode from the system setting, installable to the home screen. The stylesheet is inlined, so
  a page never arrives unstyled.

## Data

`data/races.json` is the source for the seed: 53 races in 33 cities. Every value was read from
an organiser page or a named public listing on 14 December 2026, and `data/sources.md` gives
the URL and the quoted line behind each one. A value nobody has published is left blank on
the site. Counts shown anywhere are real rows in the database.

`node scripts/sync-aims.mjs` reads the AIMS calendar and reports Indian races missing from
the file and dates that differ. It changes nothing: a person checks the organiser's page and
edits `data/races.json`. World Athletics labels are the 2026 season's. The Athletics
Federation of India's approved list stops at 2022, so no race carries an AFI entry.

## How it fits together

```
browser ──static HTML/JSON──▶ Vercel (free)          built once a day
   │                              ▲
   │ sign-in, follow, RSVP,       │ build reads the `calendar` view once
   │ city counts                  │
   ▼                              │
Supabase, ap-south-1 (free) ──────┘
   Postgres + RLS, Auth, pg_cron ──pg_net──▶ Resend (free) ──▶ reminder email
```

Browsing the race calendar never touches the database: `scripts/build-data.mjs` reads the public
`calendar` view at build time and every page is static. City counts come from
`edition_city_counts`, a table kept exact by triggers, so a page load never scans `rsvps`.

### Tables

| Table | Holds | Who can read | Who can write |
| --- | --- | --- | --- |
| `races` | name, city, state, organiser, official_url, slug, claimed_by | anyone (not `claimed_by`) | admins |
| `race_editions` | date (null when TBA), distances, entry_price, cut-offs, registration window, results_url, status | anyone | admins |
| `profiles` | user_id, display_name, city, visibility | public profiles, and your own | you |
| `rsvps` | user_id, edition_id, distance | only you | you |
| `follows` | user_id, race_id | only you | you |
| `edition_city_counts` | edition, city, going | anyone | triggers only |
| `submissions` | organiser submissions and claims | you, admins | you (insert), admins (review) |
| `deadline_notices` | which reminders went out | nobody | the reminder job |
| `runs` | a run: time, place, distance, pace, weekly repeat, private or open | open runs: anyone; private: host and joiners | the host |
| `run_joins` | who joined an open run | the runner and the host | the runner (join, leave), the host (remove) |
| `calendar_tokens` | each runner's private calendar link | only you | `my_calendar_token()` |

Migrations are in `supabase/migrations/`. The first two record the schema already on the
hosted project; the rest upgrade it.

### Bots and spam

- `robots.txt` names the search engines used in India (Google, Bing, which also feeds
  DuckDuckGo, Ecosia and Yahoo, plus DuckDuckBot, Yandex, Apple, Naver, Seznam, Petal and
  others) and the AI assistants that cite sources (GPTBot, OAI-SearchBot, ClaudeBot,
  PerplexityBot and others). SEO scrapers and bulk dataset bots are disallowed, and
  `vercel.json` turns them away at the edge. Both lists come from `lib/bots.js`.
- `/llms.txt` and `/llms-full.txt` give AI assistants every race's facts in plain text.
  The site also serves `/sitemap.xml`, `/feed.xml` (RSS), canonical URLs, `en-IN`
  hreflang, Open Graph images, and ItemList and BreadcrumbList data on every page.
  `scripts/indexnow.mjs` pings IndexNow after each daily build.
- Forms have a hidden honeypot field and a minimum fill time. A bot gets a normal-looking
  success and nothing is sent.
- The database rate-limits submissions and follows and rejects links in names.
- `/trap/` is disallowed in robots.txt and linked invisibly. Crawlers that land there are
  logged, and the admin page lists them for the edge block list.

## Run it

```bash
npm install
npm run dev          # http://localhost:3000, from data/races.json if no database is set
```

With a local Supabase (Docker):

```bash
supabase start
supabase db reset                 # migrations + supabase/seed.sql
cp .env.example .env.local        # fill in from `supabase status`
npm run build && npx serve out
npm run test:db                   # RLS, triggers, spam guards, reminder email, daily runs and the calendar feed
```

`npm run seed:sql` regenerates `supabase/seed.sql` and `data/sources.md` from `data/races.json`.

## Going live (all free tiers, no card)

Deploys are safe before the database catches up: without the newer migrations the calendar
lists every race, and daily runs show as not switched on yet. After pulling new migrations,
run `supabase db push`, then the SQL in `supabase/seed.sql`, then redeploy.

1. **Supabase.** In the hosted project (region `ap-south-1`): `supabase link`, mark the two
   baseline migrations as already applied with
   `supabase migration repair --status applied 20261201000000 20261201000100`, then run
   `supabase db push` and the SQL in `supabase/seed.sql`. Add yourself as an admin:
   `insert into admins (user_id) values ('<your auth user id>');`
2. **Email.** Make a free Resend account and verify `runcal.link`. In Supabase, open
   Auth → SMTP and enter Resend's SMTP details; the built-in sender only reaches project
   members. Then run `select vault.create_secret('<resend key>', 'resend_api_key');`
3. **Auth URLs.** Set the site URL to `https://runcal.link` and add
   `https://runcal.link/**` as a redirect URL. For Google sign-in, enable the Google
   provider under Auth → Providers with an OAuth client from Google Cloud whose redirect
   URI is `https://<project>.supabase.co/auth/v1/callback`.
4. **Vercel.** Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and
   `RUNCAL_REQUIRE_DB=1`. Create a deploy hook and save it as the GitHub secret
   `VERCEL_DEPLOY_HOOK` for the daily rebuild.
5. **Search consoles.** Verify the site in Google Search Console, Bing Webmaster Tools
   (which also covers DuckDuckGo, Ecosia and Yahoo) and Yandex Webmaster, using
   `NEXT_PUBLIC_GOOGLE_VERIFICATION`, `NEXT_PUBLIC_BING_VERIFICATION` and
   `NEXT_PUBLIC_YANDEX_VERIFICATION`, and submit `https://runcal.link/sitemap.xml`.

## Layout

```
app/(site)/        calendar, race, city, distance, results, submit, account, admin
app/widget/        the embeddable list (no site chrome)
app/*.ics, llms*, feed.xml, sitemap.js, robots.js
components/        client pieces: session, follow, RSVP, calendar list, forms
lib/               catalog (build-time read model), dates, ics, seo, bots
scripts/           build-data, seed-sql, indexnow, vercel-config, tests
supabase/          config, migrations, seed
data/              races.json (source), sources.md (provenance)
```

MIT licence.
