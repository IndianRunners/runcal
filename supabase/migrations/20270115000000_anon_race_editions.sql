-- The last anon-readable table that did not need to be readable.
--
-- race_editions was granted to anon when the calendar was read straight from it.
-- The calendar view now carries every edition field the pages need and runs as
-- its owner, so anon does not need the table itself. profiles was closed the
-- same way in 20270114000000_anon_profiles.sql.
revoke select on public.race_editions from anon;
