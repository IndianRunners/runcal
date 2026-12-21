-- No manual sign-up: an account exists only if the Strava, COROS or Garmin
-- function made it. Only the service role can write app metadata, so a direct
-- call to the public sign-up endpoint cannot carry the mark.
-- Checked at commit, because Auth inserts the row first and marks it after.
create or replace function private.provider_accounts_only()
returns trigger language plpgsql set search_path = '' as $$
begin
  if exists (select 1 from auth.users u where u.id = new.id
             and not coalesce(u.raw_app_meta_data, '{}') ?| array['strava_athlete_id', 'coros_sub', 'garmin_user_id']) then
    raise exception 'sign up with Strava, COROS or Garmin' using errcode = 'P0001';
  end if;
  return null;
end $$;

drop trigger if exists provider_accounts_only on auth.users;
create constraint trigger provider_accounts_only after insert on auth.users
  deferrable initially deferred for each row execute function private.provider_accounts_only();
