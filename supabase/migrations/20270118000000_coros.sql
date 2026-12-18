-- COROS, next to Strava rather than inside it.
--
-- A runner can connect COROS with no Strava account. Their COROS tokens, the
-- app's own OAuth client registration, and their activities live in their own
-- tables, so nothing in the Strava path changes: no column is added to a Strava
-- table, no grant is widened, and the Strava webhook, sync and stamp keep
-- reading exactly what they read before.
--
-- Everything here is owner-only: a runner reads their own rows and nothing else,
-- and the anonymous key cannot reach any of it.

create table if not exists public.coros_app (
  id boolean primary key default true check (id),
  client_id text not null,
  client_secret text,
  redirect_uri text not null,
  created_at timestamptz not null default now()
);
alter table public.coros_app enable row level security;
revoke all on public.coros_app from anon, authenticated;

create table if not exists public.coros_connections (
  user_id uuid primary key references auth.users(id) on delete cascade,
  coros_user_id text,
  coros_name text,
  scope text,
  connected_at timestamptz not null default now(),
  last_synced_at timestamptz,
  history_before date,
  history_complete boolean not null default false,
  revoked boolean not null default false
);
alter table public.coros_connections enable row level security;
revoke all on public.coros_connections from anon;
grant select, insert, update, delete on public.coros_connections to authenticated, service_role;
create policy coros_connections_own on public.coros_connections
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.coros_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  access_token text not null,
  refresh_token text,
  expires_at timestamptz
);
alter table public.coros_tokens enable row level security;
revoke all on public.coros_tokens from anon, authenticated;
grant select, insert, update, delete on public.coros_tokens to service_role;

-- The same shape the dashboard, wrap and plan already read from a Strava row,
-- with the source named, so one page can read either.
create table if not exists public.coros_activities (
  user_id uuid not null references auth.users(id) on delete cascade,
  label_id text not null,
  sport_type text,
  name text,
  started_at timestamptz,
  distance_m numeric,
  moving_time_s integer,
  elevation_m integer,
  avg_heart_rate integer,
  avg_pace_s_per_km integer,
  primary key (user_id, label_id)
);
alter table public.coros_activities enable row level security;
revoke all on public.coros_activities from anon;
grant select, insert, update, delete on public.coros_activities to authenticated, service_role;
create policy coros_activities_own on public.coros_activities
  for all to authenticated using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.coros_oauth_states (
  state uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  code_verifier text not null,
  created_at timestamptz not null default now()
);
alter table public.coros_oauth_states enable row level security;
revoke all on public.coros_oauth_states from anon, authenticated;

-- Off until it is proven. One row, read by the app and by the function.
create table if not exists public.feature_flags (
  name text primary key,
  enabled boolean not null default false,
  note text,
  updated_at timestamptz not null default now()
);
alter table public.feature_flags enable row level security;
revoke all on public.feature_flags from anon;
grant select on public.feature_flags to authenticated, service_role;
create policy feature_flags_read on public.feature_flags for select to authenticated using (true);

insert into public.feature_flags (name, enabled, note)
values ('coros', false, 'COROS connect stays hidden until the round trip and a real sync are proven')
on conflict (name) do nothing;

-- One shape for both sources, so a page can read a runner's activities without
-- caring where they came from. Nothing is switched to it yet: the dashboard,
-- wrap, plan, goals and road-to-race still read strava_activities directly until
-- this view is proven against a real COROS account.
create or replace view public.runner_activities
with (security_invoker = true) as
  select
    user_id,
    'strava'::text as source,
    strava_activity_id::text as source_id,
    sport_type,
    name,
    started_at,
    distance_m,
    moving_time_s,
    elevation_m,
    splits,
    summary_polyline,
    photo_url
  from public.strava_activities
  union all
  select
    user_id,
    'coros'::text as source,
    label_id as source_id,
    sport_type,
    name,
    started_at,
    distance_m,
    moving_time_s,
    elevation_m,
    null::jsonb as splits,
    null::text as summary_polyline,
    null::text as photo_url
  from public.coros_activities;

revoke all on public.runner_activities from anon;
grant select on public.runner_activities to authenticated, service_role;
