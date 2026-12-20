-- A run's map link must be on Google Maps or OpenStreetMap itself: the old
-- google\.[a-z.]+ also let google.evil.io through. Same test as lib/runs.js.
-- Not valid: rows saved before stay, and the page no longer links them.
alter table public.runs drop constraint if exists runs_map_url_check;
alter table public.runs add constraint runs_map_url_check check (
  map_url is null or map_url ~* '^https://((www\.)?google\.(com|co\.in)/maps|maps\.google\.(com|co\.in)/|maps\.app\.goo\.gl/|goo\.gl/maps/|(www\.)?openstreetmap\.org/)'
) not valid;

-- Race links reach the site and the reminder emails, and organisers submit
-- them: web addresses only, so a javascript: or data: link never gets in.
alter table public.races add constraint races_links_web check (
  (official_url is null or official_url ~* '^https?://')
  and (results_archive_url is null or results_archive_url ~* '^https?://')
) not valid;
alter table public.race_editions add constraint race_editions_links_web check (
  (source_url is null or source_url ~* '^https?://')
  and (results_url is null or results_url ~* '^https?://')
) not valid;
