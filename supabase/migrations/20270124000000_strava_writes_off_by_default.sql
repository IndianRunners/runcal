-- Writing into someone's Strava activities is their choice, not ours.
--
-- It used to default on: the block was treated as part of connecting, with a
-- switch to turn it off. A runner who never wanted it could not find that
-- switch, and his activity got lines he never asked for. So a connection
-- writes nothing until the runner turns it on.
--
-- Only rows the runner has never touched are changed here: the moment they
-- flip the switch themselves, description_opt_in_at is set. A runner who
-- turned it on stays on; nobody is switched on by this.
alter table public.strava_connections alter column description_opt_in set default false;

update public.strava_connections
   set description_opt_in = false
 where description_opt_in_at is null
   and description_opt_in;
