-- Run buddies: runners who ask to be found by other runners in their city.
--
-- Off until the runner ticks it, and seen only by others who ticked it too:
-- both sides chose to be found. What they see is what the tick says it shows:
-- the name, the usual pace and weekly distance from their own last four weeks
-- of runs, when they usually run, a race they are both going to, and the
-- Instagram or Strava link to say hello.
alter table public.profiles add column if not exists buddy boolean not null default false;
grant insert (buddy), update (buddy) on public.profiles to authenticated;

create function public.run_buddies()
returns table (name text, instagram text, strava_id bigint, pace_s integer, km_week numeric, usual text, same_race text)
language sql stable security definer set search_path = public as $$
  with me as (
    select p.user_id, lower(btrim(p.city)) as city from profiles p
    where p.user_id = auth.uid() and p.buddy
      and nullif(btrim(p.city), '') is not null and p.city <> 'India' -- India is only the placeholder
  ),
  them as (
    select p.user_id, coalesce(nullif(btrim(p.display_name), ''), 'Runner') as name, p.instagram,
      (select s.athlete_id from strava_connections s where s.user_id = p.user_id and not s.revoked) as strava_id
    from profiles p join me on lower(btrim(p.city)) = me.city
    where p.buddy and p.user_id <> me.user_id
  ),
  -- Four weeks of runs of a kilometre or more, for everyone in the list and the caller.
  runs as (
    select a.user_id, a.distance_m, a.moving_time_s,
      extract(hour from a.started_at at time zone 'Asia/Kolkata') as h
    from runner_activities a
    where a.user_id in (select user_id from them union select user_id from me)
      and a.sport_type in ('Run', 'TrailRun', 'VirtualRun')
      and a.started_at >= now() - interval '28 days' and a.distance_m >= 1000 and a.moving_time_s > 0
  ),
  form as (
    select user_id,
      case when count(*) >= 2 then round(sum(moving_time_s) / sum(distance_m) * 1000)::integer end as pace_s,
      round(sum(distance_m) / 4000.0, 1) as km_week,
      case when count(*) >= 3 then mode() within group (order by case when h < 9 then 'mornings' when h < 17 then 'daytime' else 'evenings' end) end as usual
    from runs group by user_id
  ),
  -- The soonest race both are going to.
  shared as (
    select distinct on (t.user_id) t.user_id, r.name
    from them t
    join rsvps theirs on theirs.user_id = t.user_id
    join rsvps mine on mine.edition_id = theirs.edition_id and mine.user_id = auth.uid()
    join race_editions e on e.id = theirs.edition_id and e.date >= (now() at time zone 'Asia/Kolkata')::date
    join races r on r.id = e.race_id
    order by t.user_id, e.date
  )
  select t.name, t.instagram, t.strava_id, f.pace_s, f.km_week, f.usual, sh.name
  from them t
  left join form f on f.user_id = t.user_id
  left join shared sh on sh.user_id = t.user_id
  -- Someone with no way to say hello is no buddy yet.
  where t.instagram is not null or t.strava_id is not null
  -- A shared race first, then the nearest pace to the caller's own.
  order by sh.name is null, abs(coalesce(f.pace_s, 99999) - coalesce((select pace_s from form where user_id = auth.uid()), 0)), t.name
  limit 40
$$;
revoke all on function public.run_buddies() from public, anon;
grant execute on function public.run_buddies() to authenticated;
