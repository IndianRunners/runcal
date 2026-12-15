-- Strava, part one: a runner's own connection, their cached activities, and
-- the race they actually ran.
--
-- Strava's API Agreement only permits showing a user's Strava data back to
-- that same user. So every table here is owner-only, and the tokens are not
-- readable by any client role at all: only the security definer functions
-- below can see them, and the OAuth exchange runs server side.
--
-- Nothing here calls Strava. Activities arrive through a cached pull that the
-- server runs when a runner asks for it or on a schedule, never on page load.

alter table public.rsvps add column if not exists ran_at timestamptz;

create table if not exists public.strava_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  athlete_id bigint not null unique,
  scope text,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  revoked boolean not null default false
);

create table if not exists public.strava_tokens (
  user_id uuid primary key references public.strava_connections(user_id) on delete cascade,
  access_token text not null,
  refresh_token text not null,
  expires_at timestamptz not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.strava_activities (
  user_id uuid not null references auth.users(id) on delete cascade,
  strava_activity_id bigint not null,
  sport_type text not null,
  name text,
  started_at timestamptz not null,
  distance_m numeric(10,1) not null check (distance_m >= 0),
  moving_time_s integer not null check (moving_time_s >= 0),
  splits jsonb,
  primary key (user_id, strava_activity_id)
);
create index if not exists strava_activities_day on public.strava_activities (user_id, started_at desc);

alter table public.strava_connections enable row level security;
alter table public.strava_activities enable row level security;
alter table public.strava_tokens enable row level security;

-- Owner only. No policy anywhere in this file names another user.
drop policy if exists "own strava connection" on public.strava_connections;
create policy "own strava connection" on public.strava_connections for select to authenticated
  using (user_id = auth.uid());

drop policy if exists "own strava activities" on public.strava_activities;
create policy "own strava activities" on public.strava_activities for select to authenticated
  using (user_id = auth.uid());

-- Writes happen server side with the service role, which bypasses RLS. The
-- browser can read its own rows and change nothing.
revoke all on public.strava_connections, public.strava_activities, public.strava_tokens from anon, authenticated;
grant select on public.strava_connections, public.strava_activities to authenticated;

-- A race counts as run when a run of that distance happened on the race date
-- in IST. Labels in the data are things like "10K", "Half Marathon", "42.195 km".
create or replace function public.distance_label_m(label text)
returns numeric language sql immutable as $$
  select case
    when label is null then null
    when lower(btrim(label)) ~ '^[0-9]+(\.[0-9]+)?\s*(k|km)$'
      then (regexp_replace(lower(btrim(label)), '[^0-9.]', '', 'g'))::numeric * 1000
    when lower(label) ~ 'half' then 21097.5
    when lower(label) ~ 'full|^marathon$' then 42195
    when lower(btrim(label)) ~ '^[0-9]+(\.[0-9]+)?\s*(m|mi|mile|miles)$'
      then (regexp_replace(lower(btrim(label)), '[^0-9.]', '', 'g'))::numeric * 1609.34
    else null
  end
$$;

-- The suggestion a runner can accept. Never ticks anything by itself.
create or replace function public.strava_race_matches(p_tolerance numeric default 0.06)
returns table (
  edition_id uuid, race_id uuid, slug text, name text, race_date date,
  distance_label text, race_distance_m numeric,
  strava_activity_id bigint, activity_name text, activity_started_at timestamptz,
  activity_distance_m numeric, ticked boolean
)
language sql stable security invoker set search_path = public as $$
  select distinct on (a.strava_activity_id)
    e.id, e.race_id, r.slug, r.name, e.date,
    v.label, public.distance_label_m(v.label),
    a.strava_activity_id, a.name, a.started_at, a.distance_m,
    s.ran_at is not null
  from public.strava_activities a
  join public.rsvps s on s.user_id = a.user_id
  join public.race_editions e on e.id = s.edition_id
  join public.races r on r.id = e.race_id
  cross join lateral unnest(coalesce(e.distances, array[]::text[])) as v(label)
  where a.user_id = auth.uid()
    and e.date is not null
    and (a.started_at at time zone 'Asia/Kolkata')::date = e.date
    and a.sport_type in ('Run', 'VirtualRun', 'TrailRun')
    and public.distance_label_m(v.label) is not null
    and abs(a.distance_m - public.distance_label_m(v.label)) <= public.distance_label_m(v.label) * p_tolerance
  order by a.strava_activity_id, abs(a.distance_m - public.distance_label_m(v.label))
$$;

-- Accepting a suggestion: the runner's own RSVP only, and only when a matching
-- activity of theirs exists.
create or replace function public.tick_race_off(p_edition uuid, p_activity bigint)
returns boolean language plpgsql security invoker set search_path = public as $$
declare hit boolean;
begin
  select exists (
    select 1
    from public.strava_activities a
    join public.race_editions e on e.id = p_edition
    cross join lateral unnest(coalesce(e.distances, array[]::text[])) as v(label)
    where a.user_id = auth.uid()
      and a.strava_activity_id = p_activity
      and e.date is not null
      and (a.started_at at time zone 'Asia/Kolkata')::date = e.date
      and public.distance_label_m(v.label) is not null
      and abs(a.distance_m - public.distance_label_m(v.label)) <= public.distance_label_m(v.label) * 0.06
  ) into hit;

  if not hit then return false; end if;

  update public.rsvps set ran_at = now()
  where user_id = auth.uid() and edition_id = p_edition and ran_at is null;
  return found;
end $$;

grant execute on function public.distance_label_m(text) to authenticated;
grant execute on function public.strava_race_matches(numeric) to authenticated;
grant execute on function public.tick_race_off(uuid, bigint) to authenticated;

-- A runner's own recent runs, for their own page only.
create or replace function public.strava_my_recent(p_limit integer default 20)
returns table (strava_activity_id bigint, name text, started_at timestamptz, distance_m numeric,
               moving_time_s integer, pace_s_per_km numeric, splits jsonb)
language sql stable security invoker set search_path = public as $$
  select a.strava_activity_id, a.name, a.started_at, a.distance_m, a.moving_time_s,
         case when a.distance_m > 0 then round(a.moving_time_s / (a.distance_m / 1000.0), 1) end,
         a.splits
  from public.strava_activities a
  where a.user_id = auth.uid()
  order by a.started_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 200))
$$;
grant execute on function public.strava_my_recent(integer) to authenticated;
