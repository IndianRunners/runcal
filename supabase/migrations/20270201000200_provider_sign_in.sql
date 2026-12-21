-- The browser that started a COROS or Garmin sign-in, so the sign-in only
-- finishes there: the same check Strava sign-up makes.
alter table public.coros_oauth_states add column if not exists browser text;
alter table public.garmin_oauth_states add column if not exists browser text;

-- One watch account belongs to one RunCal account: sign-in and the Garmin push
-- both look the runner up by it. Of any older duplicates, the most recently
-- connected keeps it.
delete from public.coros_connections c using public.coros_connections d
where c.coros_user_id = d.coros_user_id and c.user_id <> d.user_id
  and (c.connected_at, c.user_id::text) < (d.connected_at, d.user_id::text);
create unique index if not exists coros_connections_coros_user_id_key on public.coros_connections (coros_user_id);

delete from public.garmin_connections c using public.garmin_connections d
where c.garmin_user_id = d.garmin_user_id and c.user_id <> d.user_id
  and (c.connected_at, c.user_id::text) < (d.connected_at, d.user_id::text);
create unique index if not exists garmin_connections_garmin_user_id_key on public.garmin_connections (garmin_user_id);
