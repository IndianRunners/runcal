-- Course certification and labels (AIMS, World Athletics, AFI), each with the
-- page it was read from. A race with at least one is shown as a flagship race;
-- the rest are local races, listed under their city.
alter table public.races
  add column if not exists certifications jsonb not null default '[]'::jsonb;
alter table public.races drop constraint if exists races_certifications_is_array;
alter table public.races add constraint races_certifications_is_array check (jsonb_typeof(certifications) = 'array');

grant select (certifications) on public.races to anon, authenticated;

-- New columns go last: create or replace view cannot reorder existing ones.
create or replace view public.calendar as
select
  r.id as race_id, r.slug, r.name, r.city, r.state, r.organiser, r.official_url,
  r.results_archive_url, (r.claimed_by is not null) as verified, r.followers,
  e.id as edition_id, e.date, e.date_status, e.distances, e.entry_price, e.cutoffs, e.start_times,
  e.venue, e.registration_opens, e.registration_closes, e.registration_note, e.results_url, e.status,
  e.source_url, e.source_label, e.verified_on,
  r.certifications
from public.races r
join public.race_editions e on e.race_id = r.id;
grant select on public.calendar to anon, authenticated;
