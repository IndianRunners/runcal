-- One row per webhook event, so a missing write can be explained instead of
-- guessed at.
create table if not exists public.strava_webhook_log (
  id bigserial primary key,
  received_at timestamptz not null default now(),
  body jsonb,
  owner_id bigint,
  activity_id bigint,
  connected boolean,
  raced boolean,
  decision text
);
alter table public.strava_webhook_log enable row level security;
revoke all on public.strava_webhook_log from anon, authenticated;
grant all on public.strava_webhook_log to service_role;
create index if not exists strava_webhook_log_received on public.strava_webhook_log (received_at desc);
-- The id comes from a sequence, and a grant on the table alone is not enough.
grant usage, select on sequence public.strava_webhook_log_id_seq to service_role;
