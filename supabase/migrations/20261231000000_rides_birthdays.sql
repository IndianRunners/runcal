-- Two more kinds of hosted outing: a ride (cycling) and a birthday run.
-- Both follow every rule an ordinary run follows; only shakeouts are tied to a race.
alter table public.runs drop constraint if exists runs_kind_check;
alter table public.runs add constraint runs_kind_check check (
  (kind in ('run', 'ride', 'birthday') and race_slug is null)
  or (kind = 'shakeout' and race_slug is not null and visibility = 'open' and not repeats_weekly)
);
