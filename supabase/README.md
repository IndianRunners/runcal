# Backend

Postgres on Supabase (Mumbai). There is no application server: the browser talks to
Postgres through Supabase's REST API, and row level security decides what each request may see
or change. Everything is in `migrations/`, applied in order.

## Migrations

| File | What it adds |
| --- | --- |
| `20261201000000_baseline.sql` | The first schema, as it stood on the hosted project. |
| `20261201000100_races_date_status.sql` | Races without an announced date. |
| `20261214000000_editions_follows_rls.sql` | `race_editions`, `follows`, per-edition RSVPs, cached city counts, submissions and review, the `calendar` view, admins. |
| `20261214000100_deadline_reminders.sql` | The daily reminder job: `pg_cron` picks who is due, `pg_net` sends through Resend. |
| `20261214000200_spam_guards.sql` | Rate limits, link checks, the crawler trap log. |
| `20261215000000_delete_account.sql` | `delete_my_account()`. |
| `20261216000000_daily_runs.sql` | `runs`, `run_joins`, the private calendar feed. |
| `20261217000000_certifications.sql` | AIMS and World Athletics certifications on races. |
| `20261218000000_runner_pages.sql` | `profiles.handle` and the public runner page. |
| `20261219000000_strava.sql` | A runner's own Strava connection, cached activities and the race they ran. |
| `20261219000100_strava_schedule.sql` | The six-hourly Strava pull, run by `pg_cron`. |
| `20261220000000_strava_service_role.sql` | Grants the Strava function's service key access to its tables. |
| `20261221000000_shakeouts.sql` | Shakeout runs tied to a race and open two weeks before it, volunteers on a run, and the cities open runs are hosted in. |
| `20261224000000_flagship_shakeouts.sql` | `races.flagship`, and shakeout runs limited to flagship races. |
| `20261225000000_pune_international_date.sql` | Moves one date-to-be-announced edition to its listed date in place. |
| `20261227000100_hosts_attendance.sql` | `runs.hosted_by` (the club or clubs behind a run), attendance ticked by the host, and the two counts on a runner's page. |
| `20261228000000_run_fixes.sql` | Joins lock the run while places are counted, the join limit counts runs still to come, attendance only after a run starts, a hosted run counts once somebody is ticked, and calendar feed links point at the real page. |
| `20261231000000_rides_birthdays.sql` | Two more kinds of hosted outing: `ride` and `birthday`. |
| `20270101000000_review_fixes.sql` | Review fixes: city counts rebuilt and no longer decremented twice when an account is deleted, reminder emails paced and re-sent when the mail service refuses one, organiser corrections kept across seed reloads, no hosted run posted with a start already past, read grants for the service role, old logs pruned. |
| `20270102000000_strava_rides_walks.sql` | Rides and walks stored next to runs, with the climbing; only runs tick a race off or appear in the runs list. |
| `20270103000000_strava_settings_goals.sql` | His Strava settings (one switch per thing RunCal writes) and his goals per sport, both checked before they are stored. |
| `20270104000000_audit_fixes.sql` | Reminder windows and subjects as of the job's day, retries on 401/403/429/5xx, a daily Strava sync, private profiles hidden, no anonymous reads of runs, `edition_going` counts, a capped bot-trap table, quarter goals, quote kinds, names from the day, and how far back each runner's Strava history has been read. |
| `20270105000000_endurance.sql` | Swims, hours-a-week goals, race-pace goals, the multisport and gear switches, gear and per-shoe limits, activity photos, intervals.icu links (key readable by the function only), and race discipline and legs. |

## What the browser calls

| Call | Who | Does |
| --- | --- | --- |
| `calendar` (view) | anyone | Races joined to their editions. The site reads it once per build. |
| `edition_city_counts` | anyone | Going counts per city, kept exact by triggers. |
| `open_runs` (view) | anyone | Open group runs with their next date. |
| `run_people(run)` | host and joiners | First names of who is coming. Empty for everyone else. |
| `run_roster(run)` | host only | Who joined, with the attendance tick. |
| `run_host_name(run)` | anyone | The host's first name, only if their profile is public. |
| `runner_page(handle)` | anyone | A runner's upcoming races and open runs, only while they keep a handle. |
| `run_feed(token)` | calendar apps | A runner's runs as iCalendar, keyed by a private token. |
| `my_calendar_token(reset)` | signed in | Get or replace that token. |
| `approve_submission`, `reject_submission` | admins | Review queue. |
| `unsubscribe(token)` | anyone with the link | One-click unsubscribe from reminder emails. |
| `delete_my_account()` | signed in | Removes the account and everything it owns. |
| `trap_hit(user_agent)` | anyone | Logs a crawler that followed the hidden link. |

## Rules that hold everywhere

- **Names are private.** RSVPs and joins are readable only by the person who made them (and a
  run's host). The public sees counts.
- **Counts are real rows.** `edition_city_counts`, `races.followers` and `runs.joined` are moved
  only by triggers on the rows they count.
- **Clients cannot write what they do not own.** Column grants keep counters, owners and
  timestamps out of reach; policies tie every row to `auth.uid()`.
- **Accounts come only from the sign-in functions.** Strava, Garmin and COROS make them through
  the admin API, so public sign-up is off: `enable_signup` in `config.jsonc`, and "Allow new users
  to sign up" under Authentication > Sign In / Providers on the hosted project (set by hand there).
  The `provider_accounts_only` trigger on `auth.users` refuses any other account whatever that
  switch says, one added from the dashboard included.
- **Secrets live in Vault.** The Resend key is `vault.create_secret('<key>', 'resend_api_key')`.
  Settings that are not secret are in `private.settings`.

## Working on it

```bash
supabase start        # local stack in Docker
supabase db reset     # every migration, then seed.sql
npm run test:db       # real Auth users against the REST API, the path the browser takes
```

`seed.sql` is generated from `data/races.json` by `npm run seed:sql`. Do not edit it by hand.
New migrations get a timestamped file; never edit one that has been applied to the hosted project.

## Going live

Merging to `main` runs `.github/workflows/db-deploy.yml`, which calls `scripts/db-deploy.sh`:
pending migrations, then `seed.sql`. It needs one repository secret, `SUPABASE_DB_URL` (the
Session pooler connection string from Supabase > Connect). Add `VERCEL_DEPLOY_HOOK` as well and
the site rebuilds once the data is in.
