-- Pune International Marathon: the date-to-be-announced edition becomes the
-- AIMS calendar date. Updating the row in place keeps anyone following it.
update public.race_editions e
set date = '2027-12-05', date_status = 'confirmed', status = 'provisional'
from public.races r
where r.id = e.race_id and r.slug = 'pune-international-marathon' and e.date is null
  and not exists (select 1 from public.race_editions x where x.race_id = r.id and x.date = '2027-12-05');
