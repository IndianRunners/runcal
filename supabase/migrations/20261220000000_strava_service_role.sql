-- The strava function reads and writes these four tables with the service key.
-- The earlier migrations revoke everything from anon and authenticated, and
-- service_role never had an explicit grant on them, so every call from the
-- function came back "permission denied for table strava_oauth_states" (42501).
-- That broke connect (which records a state) and the callback (which reads it).
--
-- Grant service_role only what the function does, on these four tables and
-- nothing else. anon and authenticated keep their existing access, which for
-- the oauth state table and the token table is nothing at all.

grant select, insert, update, delete on public.strava_oauth_states to service_role;
grant select, insert, update, delete on public.strava_connections to service_role;
grant select, insert, update, delete on public.strava_activities to service_role;
grant select, insert, update, delete on public.strava_tokens to service_role;
