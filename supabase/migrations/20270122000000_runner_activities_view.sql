-- One shape for both sources, carrying every column the pages already read, so
-- switching a page from strava_activities to runner_activities changes nothing
-- for a Strava runner and gives a COROS runner their own rows.
--
-- Columns that only Strava has (route, splits, photo, tags) are null for COROS
-- rather than invented.
alter table public.coros_activities add column if not exists sport_code integer;

drop view if exists public.runner_activities;

create view public.runner_activities
with (security_invoker = true) as
  select
    user_id,
    'strava'::text as source,
    strava_activity_id::text as source_id,
    strava_activity_id,
    sport_type,
    name,
    started_at,
    distance_m,
    moving_time_s,
    elevation_m,
    splits,
    summary_polyline,
    photo_url,
    tags_set
  from public.strava_activities
  union all
  select
    user_id,
    'coros'::text as source,
    label_id as source_id,
    null::bigint as strava_activity_id,
    sport_type,
    name,
    started_at,
    distance_m,
    moving_time_s,
    elevation_m,
    null::jsonb as splits,
    null::text as summary_polyline,
    null::text as photo_url,
    null::text[] as tags_set
  from public.coros_activities;

revoke all on public.runner_activities from anon;
grant select on public.runner_activities to authenticated, service_role;
