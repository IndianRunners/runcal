-- Signed-out visitors never read profiles directly: public runner pages and run
-- rosters go through runner_page / run_people, which return only what they show.
-- Without this, anon could list every public profile with its user_id and timestamps.
revoke select on public.profiles from anon;

-- Signed-in-only helpers; anon has no reason to call them.
revoke execute on function public.strava_my_recent from public, anon;
revoke execute on function public.strava_race_matches from public, anon;
revoke execute on function public.tick_race_off from public, anon;
grant execute on function public.strava_my_recent, public.strava_race_matches, public.tick_race_off to authenticated, service_role;
