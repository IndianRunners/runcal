-- Air quality in the weather line is off for new runners until they tick it.
-- Runners connected before now keep it as they had it: on unless turned off.
update public.strava_connections set prefs = prefs || '{"aqi": true}'::jsonb where not (prefs ? 'aqi');
