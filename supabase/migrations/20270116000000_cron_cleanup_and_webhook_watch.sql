-- Two cron fixes.
--
-- 1. runcal-refresh-city-counts has failed every minute since the editions model
-- landed: it refreshes public.race_city_counts, which no longer exists. Nothing
-- reads that view any more; the city counts on a race page come from
-- edition_city_counts, which is maintained by trigger. So the job goes.
select cron.unschedule('runcal-refresh-city-counts')
 where exists (select 1 from cron.job where jobname = 'runcal-refresh-city-counts');

-- 2. A lapsed Strava webhook subscription must not look like a quiet week.
-- Once a day, look at the newest webhook event and leave one alert row when
-- nothing has arrived for 48 hours. The row is the tell: it stays until events
-- start arriving again, and it is cleared the next time the check finds fresh
-- traffic.
create table if not exists public.ops_alerts (
  id bigserial primary key,
  kind text not null,
  detail text not null,
  created_at timestamptz not null default now()
);
alter table public.ops_alerts enable row level security;
revoke all on public.ops_alerts from anon, authenticated;
grant select, insert, delete on public.ops_alerts to service_role;

create or replace function private.check_strava_webhook(p_quiet_after interval default interval '48 hours')
returns text language plpgsql security definer set search_path = public as $$
declare last_seen timestamptz;
begin
  select max(received_at) into last_seen from public.strava_webhook_log;
  if last_seen is not null and last_seen >= now() - p_quiet_after then
    delete from public.ops_alerts where kind = 'strava_webhook_quiet';
    return format('webhook alive, last event %s', last_seen);
  end if;
  if not exists (select 1 from public.ops_alerts where kind = 'strava_webhook_quiet') then
    insert into public.ops_alerts (kind, detail)
    values ('strava_webhook_quiet', format('no Strava webhook event since %s', coalesce(last_seen::text, 'ever')));
  end if;
  return format('webhook quiet, last event %s', coalesce(last_seen::text, 'ever'));
end $$;
revoke all on function private.check_strava_webhook(interval) from public, anon, authenticated;

select cron.unschedule('strava-webhook-quiet')
 where exists (select 1 from cron.job where jobname = 'strava-webhook-quiet');
select cron.schedule('strava-webhook-quiet', '20 21 * * *', $$select private.check_strava_webhook()$$);
