-- COROS and Garmin rows are written only by their functions (service role); the
-- site only reads them.
--
-- COROS sign-in finds the account by coros_connections.coros_user_id. A runner
-- could set that column on their own row to somebody else's COROS id, and that
-- person's next COROS sign-in would land in the runner's account, tokens and
-- runs included. They could also add made-up COROS runs, which feed the pace and
-- weekly kilometres run buddies see.
revoke insert, update, delete on public.coros_connections, public.coros_activities from authenticated;

-- Garmin tokens stay on the server: the page reads the name and dates only.
revoke select on public.garmin_connections from authenticated;
grant select (user_id, garmin_user_id, display_name, scope, permissions, connected_at, last_synced_at, revoked)
  on public.garmin_connections to authenticated;
