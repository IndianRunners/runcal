-- A race day may name the run after the race and tag it Competition; the other
-- tags are his to set, one activity at a time.
alter table public.strava_connections
  add column if not exists race_title_opt_in boolean not null default true;

alter table public.strava_activities
  add column if not exists title_line text,                              -- the name we set, so we can tell ours from his
  add column if not exists title_locked boolean not null default false,  -- he renamed ours: never touch it again
  add column if not exists tags_set text[] not null default '{}';        -- the tags we turned on

grant update (race_title_opt_in) on public.strava_connections to authenticated;
