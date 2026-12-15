-- The push subscription, and the line we own in an activity description.
--
-- Strava allows one subscription per application, so its id and verify token are
-- stored here to be renewed or deleted later. Only the service role touches it.
create table if not exists public.strava_webhook (
  id uuid primary key default gen_random_uuid(),
  subscription_id bigint,
  verify_token text not null,
  callback_url text not null,
  created_at timestamptz not null default now()
);
alter table public.strava_webhook enable row level security;
revoke all on public.strava_webhook from anon, authenticated;
grant all on public.strava_webhook to service_role;

-- The last countdown line written into an activity, so the page and the
-- activity can be checked against each other.
alter table public.strava_activities add column if not exists road_line text;
