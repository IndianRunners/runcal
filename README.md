# RunCal

The Indian race calendar that tells you before registration closes.

**Live: [runcal.link](https://runcal.link)**

![RunCal calendar on desktop](docs/screenshot-desktop.png)

| Race page | Phone |
| --- | --- |
| ![Race page](docs/screenshot-race.png) | ![Calendar on a phone](docs/screenshot-phone.png) |

Every upcoming race in one screen: date, distances, entry fee, and whether entries are
open, closing or closed. Tap the bell on any race, give an email, and RunCal writes to you
the day registration opens and 7, 3 and 1 day before it closes. "Goa Marathon entries close
in 3 days" is the message.

## What is in it

- **Calendar.** Search, city, distance and "entries open" filters, a month strip, and a
  closing-soon rail. Races without an announced date sit at the end as "Date to be
  announced", never at the top.
- **Race pages.** Date, distances, fee per distance, start times, cut-offs, registration
  window with a countdown, directions, last edition's results, the official link, and how
  many runners are going from each city. `SportsEvent` structured data on every dated race.
- **Deadline follows.** Email sign-in through Supabase Auth (a one-time link, no password).
  Reminders go out from Postgres every morning at 09:00 IST, with one-click unsubscribe.
- **Organisers.** Anyone can submit a race, claim a listing or send a correction. Everything
  goes to a review queue at `/admin/`; an approved claim gives the race a verified badge.
- **Add to calendar.** `/race/<slug>/calendar.ics` per race (race day plus the closing date),
  `/calendar.ics` for everything, and a Google Calendar button.
- **Who is going.** Counts by city only. Names are never shown next to a race.
- **Widget.** Two lines of HTML put the calendar on a club site, with a backlink. See `/embed/`.
- **Results archive.** `/results/`, linked to the organiser or timing partner.

## Data

`data/races.json` is the source for the seed: 26 races in 19 cities. Every value was read from
an organiser page or a named public listing on 14 December 2026, and `data/sources.md` gives
the URL and the quoted line behind each one. A value nobody has published is left blank on
the site. Counts shown anywhere are real rows in the database.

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

Plain browsing never touches the database: `scripts/build-data.mjs` reads the public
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
npm run test:db                   # RLS, triggers, spam guards, reminder email end to end
```

`npm run seed:sql` regenerates `supabase/seed.sql` and `data/sources.md` from `data/races.json`.

## Going live (all free tiers, no card)

The site live today reads the older tables (`rsvps.race_slug`, `race_city_counts`). The
migrations below replace them, so push the migrations and deploy this code in the same
sitting: run step 1, then trigger the Vercel deploy straight away.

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
app/(site)/        calendar, race, city, distance, deadlines, results, submit, account, admin
app/widget/        the embeddable list (no site chrome)
app/*.ics, llms*, feed.xml, sitemap.js, robots.js
components/        client pieces: session, follow, RSVP, calendar list, forms
lib/               catalog (build-time read model), dates, ics, seo, bots
scripts/           build-data, seed-sql, indexnow, vercel-config, tests
supabase/          config, migrations, seed
data/              races.json (source), sources.md (provenance)
```

MIT licence.
