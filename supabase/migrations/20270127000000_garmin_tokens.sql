-- The tokens Garmin issues per runner, and the state we keep between the
-- authorise redirect and the callback. Same shape as the COROS tables.
alter table public.garmin_connections
  add column if not exists access_token text,
  add column if not exists refresh_token text,
  add column if not exists token_expires_at timestamptz,
  add column if not exists permissions text[];

create table if not exists public.garmin_oauth_states (
  state uuid primary key,
  user_id uuid references auth.users(id) on delete cascade,
  mode text not null default 'account',
  code_verifier text not null,
  created_at timestamptz not null default now()
);
alter table public.garmin_oauth_states enable row level security;
revoke all on public.garmin_oauth_states from anon, authenticated;
grant select, insert, update, delete on public.garmin_oauth_states to service_role;

-- A push arrives with no user token, so the function finds the runner by the
-- Garmin user id alone.
create index if not exists garmin_connections_user_idx on public.garmin_connections (garmin_user_id);
