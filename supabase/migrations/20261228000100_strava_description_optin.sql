-- Writing into someone's activity description is their choice, not ours.
-- The switch starts off for every connection, old and new.
alter table public.strava_connections
  add column if not exists description_opt_in boolean not null default false,
  add column if not exists description_opt_in_at timestamptz;

-- The runner may flip only their own two columns, nothing else on the row.
grant update (description_opt_in, description_opt_in_at) on public.strava_connections to authenticated;
drop policy if exists "own strava switch" on public.strava_connections;
create policy "own strava switch" on public.strava_connections for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
