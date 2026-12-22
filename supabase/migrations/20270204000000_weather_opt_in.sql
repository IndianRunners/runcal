-- Temperature and air quality are off for everyone until ticked. The air quality tick of runners
-- connected before 20270201000100 was put there for them, so it is taken back.
-- A weather tick is only ever the runner's own, and stays.
update public.strava_connections set prefs = prefs - 'aqi' where prefs ? 'aqi';
