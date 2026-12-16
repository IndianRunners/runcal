-- His settings and goals, kept on his own Strava connection: one switch per
-- thing RunCal writes, and distance or count goals per sport. Both go when he
-- disconnects, with the runs they are measured against. A missing switch is on.
alter table public.strava_connections
  add column if not exists prefs jsonb not null default '{}'::jsonb,
  add column if not exists goals jsonb not null default '{}'::jsonb;

-- Only known switches, and only true or false.
create or replace function public.strava_prefs_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(p) e
     where e.key not in ('run', 'ride', 'walk', 'quotes', 'countdown', 'moment_names', 'goal_line')
        or jsonb_typeof(e.value) <> 'boolean')
$$;

-- { "run": { "month_km": 150, "week_count": 4 }, ... }: known sports, known
-- goals, and a positive number of sensible size.
create or replace function public.strava_goals_ok(g jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(g) = 'object' and not exists (
    select 1 from jsonb_each(g) s
     where s.key not in ('run', 'ride', 'walk')
        or jsonb_typeof(s.value) <> 'object'
        or exists (
          select 1 from jsonb_each(s.value) t
           where t.key not in ('week_km', 'month_km', 'year_km', 'week_count')
              or jsonb_typeof(t.value) <> 'number'
              or (t.value #>> '{}')::numeric <= 0
              or (t.value #>> '{}')::numeric > 50000))
$$;

alter table public.strava_connections drop constraint if exists strava_prefs_valid;
alter table public.strava_connections add constraint strava_prefs_valid check (public.strava_prefs_ok(prefs));
alter table public.strava_connections drop constraint if exists strava_goals_valid;
alter table public.strava_connections add constraint strava_goals_valid check (public.strava_goals_ok(goals));

-- The race-day name switch had no place on the page until now; it joins these.
grant update (prefs, goals, race_title_opt_in) on public.strava_connections to authenticated;
