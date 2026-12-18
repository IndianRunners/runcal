-- Garmin, alongside Strava and COROS.
--
-- Tables and the shared view only. The connect function needs the portal's own
-- endpoints, scopes and push registration, which are behind his login, so this
-- lands first and stays behind a flag that is off.
create table if not exists public.garmin_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  garmin_user_id text,
  display_name text,
  scope text,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  revoked boolean not null default false
);
alter table public.garmin_connections enable row level security;
revoke all on public.garmin_connections from anon, authenticated;
grant select on public.garmin_connections to authenticated;
grant select, insert, update, delete on public.garmin_connections to service_role;
drop policy if exists garmin_connections_own on public.garmin_connections;
create policy garmin_connections_own on public.garmin_connections
  for select to authenticated using (auth.uid() = user_id);

create table if not exists public.garmin_activities (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_id text not null,
  sport_type text,
  name text,
  started_at timestamptz,
  distance_m numeric,
  moving_time_s integer,
  elevation_m integer,
  avg_heart_rate integer,
  primary key (user_id, activity_id)
);
alter table public.garmin_activities enable row level security;
revoke all on public.garmin_activities from anon, authenticated;
grant select on public.garmin_activities to authenticated;
grant select, insert, update, delete on public.garmin_activities to service_role;
drop policy if exists garmin_activities_own on public.garmin_activities;
create policy garmin_activities_own on public.garmin_activities
  for select to authenticated using (auth.uid() = user_id);

-- One shape for every source, so no page has to care which watch a runner wears.
drop view if exists public.runner_activities;
create view public.runner_activities
with (security_invoker = true) as
  select user_id, 'strava'::text as source, strava_activity_id::text as source_id,
    strava_activity_id, sport_type, name, started_at, distance_m, moving_time_s, elevation_m,
    splits, summary_polyline, photo_url, tags_set
  from public.strava_activities
  union all
  select user_id, 'coros'::text, label_id, null::bigint, sport_type, name, started_at,
    distance_m, moving_time_s, elevation_m, null::jsonb, null::text, null::text, null::text[]
  from public.coros_activities
  union all
  select user_id, 'garmin'::text, activity_id, null::bigint, sport_type, name, started_at,
    distance_m, moving_time_s, elevation_m, null::jsonb, null::text, null::text, null::text[]
  from public.garmin_activities;

revoke all on public.runner_activities from anon;
grant select on public.runner_activities to authenticated, service_role;

insert into public.feature_flags (name, enabled, note)
values ('garmin', false, 'Show the Garmin card on the account page'),
       ('garmin_signin', false, 'Offer Garmin as a way to sign in'),
       ('garmin_after_strava', false, 'Whether a Strava account may add Garmin later, the same question COROS has')
on conflict (name) do nothing;

-- The sign-in sheet needs one boolean and a signed-out visitor cannot read the
-- flags table, exactly as with COROS.
create or replace function public.garmin_signin_open()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select enabled from public.feature_flags where name = 'garmin_signin'), false);
$$;
revoke all on function public.garmin_signin_open() from public;
grant execute on function public.garmin_signin_open() to anon, authenticated;
