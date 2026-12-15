-- The shape of a run, kept beside the run.
--
-- The activity summary Strava returns already carries map.summary_polyline, so
-- storing it costs no extra API call. The road-to-race card draws it in the
-- browser; nothing here is a second source of truth about the run.
alter table public.strava_activities add column if not exists summary_polyline text;
