-- The block is part of what connecting gives you, and the account page now
-- shows it before anyone connects. So it is on from the start, and the switch
-- is there to turn it off.
alter table public.strava_connections alter column description_opt_in set default true;
-- Connections made before the disclosure existed get the same treatment; the
-- timestamp stays null because the runner has not changed anything themselves.
update public.strava_connections set description_opt_in = true, description_opt_in_at = null
 where description_opt_in_at is null;
