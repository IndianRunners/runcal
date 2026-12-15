-- The periodic Strava pull, entirely inside Supabase: pg_cron wakes pg_net,
-- pg_net calls the strava function, the function refreshes tokens and caches
-- activities. No Vercel cron, no browser call, no polling on a page load.
--
-- The function URL and the service key are read from Vault at run time, so
-- nothing secret is written into a migration. Until they are set the job runs
-- and does nothing, which is the safe default.

create table if not exists public.strava_oauth_states (
  state uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.strava_oauth_states enable row level security;
revoke all on public.strava_oauth_states from anon, authenticated;

create or replace function private.strava_secret(k text) returns text
language sql stable security definer set search_path = public as $$
  select decrypted_secret from vault.decrypted_secrets where name = k
$$;

-- One call per run. The function itself skips anyone synced in the last ten
-- minutes and returns quickly when nobody needs it, which keeps the Strava
-- read budget (100 per 15 minutes, 1,000 a day) untouched on quiet days.
create or replace function private.strava_sync_now() returns bigint
language plpgsql security definer set search_path = public as $$
declare
  endpoint text := private.strava_secret('strava_sync_url');
  key text := private.strava_secret('strava_sync_key');
begin
  if endpoint is null or key is null then
    return null;
  end if;
  return net.http_post(
    url := endpoint,
    headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Bearer ' || key),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end $$;
revoke all on function private.strava_sync_now() from public, anon, authenticated;

select cron.unschedule('strava-sync') where exists (select 1 from cron.job where jobname = 'strava-sync');
select cron.schedule('strava-sync', '15 */6 * * *', $$select private.strava_sync_now()$$);
