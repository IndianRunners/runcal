-- The quote belongs to the activity, not to the moment: it is chosen once from
-- the activity id and stored here, so a later refresh cannot re-roll it.
alter table public.strava_activities add column if not exists road_quote text;
alter table public.strava_activities add column if not exists road_author text;
