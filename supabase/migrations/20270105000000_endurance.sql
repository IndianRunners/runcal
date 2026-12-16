-- Swims, triathlon and duathlon, gear, photos and intervals.icu.

-- Switches: swims are on like the other sports; multisport (bricks, duathlon
-- sessions, the triathlon build timeline) and gear stay off until turned on.
-- race_goal is one of the pace templates; plan_weeks is the length of the
-- build he follows for the timeline.
create or replace function public.strava_prefs_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(p) e
     where case
       when e.key = 'quote_kind' then e.value not in ('"any"'::jsonb, '"grit"'::jsonb, '"calm"'::jsonb)
       when e.key = 'race_goal' then e.value not in ('"5k25"'::jsonb, '"10k50"'::jsonb, '"hm2"'::jsonb, '"m4"'::jsonb)
       when e.key = 'plan_weeks' then e.value not in ('12'::jsonb, '16'::jsonb, '20'::jsonb, '24'::jsonb)
       when e.key in ('run', 'ride', 'walk', 'swim', 'quotes', 'countdown', 'moment_names', 'goal_line',
                      'smart_names', 'multisport', 'gear') then jsonb_typeof(e.value) <> 'boolean'
       else true end)
$$;

-- Swim goals, and hours a week for any sport.
create or replace function public.strava_goals_ok(g jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(g) = 'object' and not exists (
    select 1 from jsonb_each(g) s
     where s.key not in ('run', 'ride', 'walk', 'swim')
        or jsonb_typeof(s.value) <> 'object'
        or exists (
          select 1 from jsonb_each(s.value) t
           where t.key not in ('week_km', 'month_km', 'quarter_km', 'year_km', 'week_h', 'week_count')
              or jsonb_typeof(t.value) <> 'number'
              or (t.value #>> '{}')::numeric <= 0
              or (t.value #>> '{}')::numeric > 50000))
$$;

-- His shoes and bikes as Strava counts them, written by the function only.
alter table public.strava_connections add column if not exists gear jsonb;
-- The kilometres at which he wants a shoe flagged, by Strava gear id.
alter table public.strava_connections add column if not exists gear_limits jsonb not null default '{}'::jsonb;
create or replace function public.gear_limits_ok(g jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(g) = 'object'
     and (select count(*) from jsonb_object_keys(g)) <= 40
     and not exists (
       select 1 from jsonb_each(g) e
        where length(e.key) > 40 or jsonb_typeof(e.value) <> 'number'
           or (e.value #>> '{}')::numeric < 100 or (e.value #>> '{}')::numeric > 5000)
$$;
alter table public.strava_connections drop constraint if exists gear_limits_valid;
alter table public.strava_connections add constraint gear_limits_valid check (public.gear_limits_ok(gear_limits));
grant update (gear_limits) on public.strava_connections to authenticated;

-- The activity's own primary photo, shown only to him.
alter table public.strava_activities add column if not exists photo_url text;

-- intervals.icu, linked with his own API key. The function writes and reads the
-- key; a browser can see that it is linked, and remove it, never read the key.
create table if not exists public.intervals_links (
  user_id uuid primary key references auth.users (id) on delete cascade,
  athlete_id text not null check (athlete_id ~ '^i?[0-9]{1,12}$'),
  api_key text not null check (api_key ~ '^[A-Za-z0-9]{8,64}$'),
  linked_at timestamptz not null default now()
);
alter table public.intervals_links enable row level security;
revoke all on public.intervals_links from anon, authenticated;
grant select (user_id, athlete_id, linked_at), delete on public.intervals_links to authenticated;
grant select, insert, update, delete on public.intervals_links to service_role;
drop policy if exists intervals_links_own on public.intervals_links;
create policy intervals_links_own on public.intervals_links for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists intervals_links_unlink on public.intervals_links;
create policy intervals_links_unlink on public.intervals_links for delete to authenticated using (user_id = (select auth.uid()));

-- Triathlon, duathlon and aquathlon races, with their legs as the organiser
-- publishes them, e.g. [{"sport":"swim","km":1.9},{"sport":"bike","km":90},{"sport":"run","km":21.1}].
alter table public.races add column if not exists discipline text not null default 'run';
alter table public.races drop constraint if exists races_discipline_valid;
alter table public.races add constraint races_discipline_valid check (discipline in ('run', 'triathlon', 'duathlon', 'aquathlon'));
alter table public.races add column if not exists legs jsonb;
create or replace function public.race_legs_ok(l jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select l is null or (jsonb_typeof(l) = 'array' and jsonb_array_length(l) between 2 and 5 and not exists (
    select 1 from jsonb_array_elements(l) x
     where jsonb_typeof(x) <> 'object'
        or coalesce(x ->> 'sport', '') not in ('swim', 'bike', 'run')
        or jsonb_typeof(x -> 'km') <> 'number'
        or (x ->> 'km')::numeric <= 0 or (x ->> 'km')::numeric > 500))
$$;
alter table public.races drop constraint if exists races_legs_valid;
alter table public.races add constraint races_legs_valid check (public.race_legs_ok(legs));
grant select (discipline, legs) on public.races to anon, authenticated;
