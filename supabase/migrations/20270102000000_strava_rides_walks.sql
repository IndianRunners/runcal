-- Rides and walks are now stored next to runs, each for its own block in the
-- runner's Strava description. Everything that is about running reads runs only.

-- The climbing on a ride, for "1,240 m climbed this month".
alter table public.strava_activities add column if not exists elevation_m numeric(7,1);

-- A 21 km ride on race day is not a half marathon: only runs can tick a race off.
-- (The suggestions already read runs only; the tick itself did not check.)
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
      and a.sport_type in ('Run', 'VirtualRun', 'TrailRun')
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

-- The runs list on the account page stays a list of runs.
create or replace function public.strava_my_recent(p_limit integer default 20)
returns table (strava_activity_id bigint, name text, started_at timestamptz, distance_m numeric,
               moving_time_s integer, pace_s_per_km numeric, splits jsonb)
language sql stable security invoker set search_path = public as $$
  select a.strava_activity_id, a.name, a.started_at, a.distance_m, a.moving_time_s,
         case when a.distance_m > 0 then round(a.moving_time_s / (a.distance_m / 1000.0), 1) end,
         a.splits
  from public.strava_activities a
  where a.user_id = auth.uid()
    and a.sport_type in ('Run', 'VirtualRun', 'TrailRun')
  order by a.started_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 200))
$$;
