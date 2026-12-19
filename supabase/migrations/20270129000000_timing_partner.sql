-- The company that timed a race's latest edition (Sports Timing Solutions,
-- MySamay, ...), read from the organiser's results or the timer's own page.
-- Shown on the race page next to its results.
alter table public.races add column if not exists timing_partner text;
alter table public.races drop constraint if exists races_timing_partner_len;
alter table public.races add constraint races_timing_partner_len check (timing_partner is null or char_length(timing_partner) between 2 and 60);
grant select (timing_partner) on public.races to anon, authenticated;
