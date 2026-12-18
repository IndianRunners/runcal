-- The weekly backup existed only as a cron made in the dashboard, so it could not
-- be rebuilt from this repo and had never recorded a run. It is a migration now,
-- and it authenticates the way the scheduled Strava sync does: the service key
-- comes from Vault at run time, so no secret is written into the repo.
--
-- The legacy x-backup-token header stays alongside it, because the backup
-- function was written against that token and still accepts it; the bearer is
-- what the function's service check reads first.
select cron.unschedule('runcal-weekly-backup')
 where exists (select 1 from cron.job where jobname = 'runcal-weekly-backup');

select cron.schedule('runcal-weekly-backup', '30 2 * * 0', $$
  select net.http_post(
    url := 'https://otsgsyrloyewwnbnnnzm.supabase.co/functions/v1/backup',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || private.strava_secret('strava_sync_key'),
      'x-backup-token', (select token::text from public.backup_token limit 1)
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 180000
  )
$$);
