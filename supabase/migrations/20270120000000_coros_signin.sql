-- COROS as a way in, not just a connect.
--
-- The connect flow already exists and is on. This adds the sign-in shape beside
-- it, behind its own flag: a runner with no Strava account can authorise COROS,
-- get an account here, and land signed in. The flag stays off until the round
-- trip is proven and until the change to live sign-in has been cleared.
alter table public.coros_oauth_states
  add column if not exists mode text not null default 'connect';

insert into public.feature_flags (name, enabled, note)
values ('coros_signin', false, 'COROS as a way in for runners with no Strava account; off until proven')
on conflict (name) do nothing;
