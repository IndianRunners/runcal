-- Anonymous readers get no account identifiers.
--
-- Two relations were readable with the publishable (anon) key and did not need
-- to be.
--
-- profiles carried user_id, a uuid, and created_at to anyone reading a public
-- profile. Nothing public reads the table: the public runner page calls
-- runner_page(), which returns a handle, a name and a city and never a uuid,
-- and a signed-in runner reads their own row as an authenticated user. So anon
-- loses the table rather than the column, and no account id leaves the database
-- on that path at all.
revoke select on public.profiles from anon;

-- race_editions was granted to anon when the calendar was read straight from
-- it. The calendar view now carries every edition field the pages need and runs
-- as its owner, so anon does not need the table itself.
revoke select on public.race_editions from anon;
