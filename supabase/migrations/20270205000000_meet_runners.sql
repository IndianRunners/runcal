-- Three ways to meet runners in person.

-- 1. Breakfast after the race: an open meet-up tied to a race, like a shakeout,
--    on race day itself. It opens with the shakeouts, two weeks before.
alter table public.runs drop constraint if exists runs_kind_check;
alter table public.runs add constraint runs_kind_check check (
  (kind in ('run', 'ride', 'birthday') and race_slug is null)
  or (kind in ('shakeout', 'breakfast') and race_slug is not null and visibility = 'open' and not repeats_weekly)
);

create or replace function public.run_host_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Asia/Kolkata')::date;
  run_day date := (new.starts_at at time zone 'Asia/Kolkata')::date;
  race_day date;
  race_city text;
begin
  if tg_op = 'INSERT' then
    if (select count(*) from runs where host_id = new.host_id and created_at > now() - interval '1 day') >= 10 then
      raise exception 'too many runs today';
    end if;
    if (select count(*) from runs where host_id = new.host_id and not cancelled
        and (repeats_weekly or starts_at > now())) >= 40 then
      raise exception 'too many live runs';
    end if;
    if new.starts_at < now() - interval '1 day' or new.starts_at > now() + interval '1 year' then
      raise exception 'pick a date within the next year';
    end if;
    -- A runner's own sign-in only: the service key is how a past run is put right.
    if auth.uid() is not null and new.visibility = 'open' and not new.repeats_weekly
       and new.starts_at < now() - interval '15 minutes' then
      raise exception 'start time: already passed';
    end if;
    new.joined := 0;
    new.volunteers := 0;
  else
    -- only the trigger on run_joins moves the counts; it runs one level down
    if pg_trigger_depth() = 1 then new.joined := old.joined; new.volunteers := old.volunteers; end if;
    new.host_id := old.host_id;
    new.kind := old.kind;
    new.race_slug := old.race_slug;
    if auth.uid() is not null and old.starts_at > now() and new.starts_at <= now() then
      raise exception 'start time: already passed';
    end if;
  end if;

  if new.kind in ('shakeout', 'breakfast') then
    if tg_op = 'INSERT' or new.starts_at is distinct from old.starts_at then
      if not exists (select 1 from races where slug = new.race_slug and flagship) then
        raise exception 'shakeout: flagship races only';
      end if;
      select e.date, r.city into race_day, race_city
      from race_editions e join races r on r.id = e.race_id
      where r.slug = new.race_slug and e.date >= today and e.status in ('scheduled', 'provisional')
      order by e.date limit 1;
      if race_day is null then raise exception 'shakeout: this race has no date yet'; end if;
      if today < race_day - 14 then raise exception 'shakeout: opens two weeks before race day'; end if;
      if run_day > race_day or run_day < race_day - 14 then
        raise exception 'shakeout: must be in the two weeks before race day';
      end if;
      if new.kind = 'breakfast' and run_day <> race_day then raise exception 'breakfast: must be on race day'; end if;
      new.city := race_city;
    else
      new.city := old.city;
    end if;
  elsif new.visibility = 'open' and (tg_op = 'INSERT' or new.city is distinct from old.city
        or new.visibility is distinct from old.visibility) then
    if new.city is null or not (new.city = any (public.run_cities())) then
      raise exception 'open runs: pick one of the listed cities';
    end if;
  end if;

  new.updated_at := now();
  return new;
end $$;

-- Breakfast is not a run: it never counts as one on a runner's page.
create or replace function public.runner_page(p_handle text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'handle', p.handle,
    'name', p.display_name,
    'city', p.city,
    'races', coalesce((
      select jsonb_agg(jsonb_build_object('slug', r.slug, 'date', e.date, 'distance', v.distance) order by e.date nulls last)
      from rsvps v
      join race_editions e on e.id = v.edition_id
      join races r on r.id = e.race_id
      where v.user_id = p.user_id
        and (e.date is null or e.date >= (now() at time zone 'Asia/Kolkata')::date)
    ), '[]'::jsonb),
    'runs', coalesce((
      select jsonb_agg(to_jsonb(o) order by o.next_at)
      from open_runs o join runs x on x.id = o.id
      where x.host_id = p.user_id
    ), '[]'::jsonb),
    'ran_together', (select count(*) from run_joins j join runs x on x.id = j.run_id
                     where j.user_id = p.user_id and j.attended and x.kind <> 'breakfast'),
    'hosted', (select count(*) from runs x where x.host_id = p.user_id and x.visibility = 'open' and x.kind <> 'breakfast'
               and not x.cancelled and x.starts_at < now()
               and exists (select 1 from run_joins j where j.run_id = x.id and j.attended))
  )
  from profiles p
  where p.handle is not null and p.handle = lower(btrim(p_handle))
    and (p.visibility = 'public' or p.user_id = auth.uid())
$$;

-- 2. "I am coming alone": said when joining, seen by the people on that run.
alter table public.run_joins add column if not exists solo boolean not null default false;

drop function public.run_people(uuid);
create function public.run_people(p_run uuid)
 returns table(name text, is_host boolean, role text, instagram text, strava_id bigint, solo boolean)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with r as (select * from runs where id = p_run),
  allowed as (
    select 1 from r where r.host_id = auth.uid()
      or exists (select 1 from run_joins j where j.run_id = p_run and j.user_id = auth.uid())
  )
  select coalesce(nullif(btrim(p.display_name), ''), 'Runner'), u.is_host, u.role, p.instagram,
    (select s.athlete_id from strava_connections s where s.user_id = u.user_id and not s.revoked),
    u.solo
  from (
    select r.host_id as user_id, true as is_host, 'runner'::text as role, null::timestamptz as at, false as solo from r
    union all
    select j.user_id, false, j.role, j.created_at, j.solo from run_joins j where j.run_id = p_run
  ) u
  left join profiles p on p.user_id = u.user_id
  where exists (select 1 from allowed)
    and (u.is_host or coalesce(p.show_me, false) or u.user_id = auth.uid())
  order by u.is_host desc, u.at
$function$;
revoke all on function public.run_people(uuid) from public;
grant execute on function public.run_people(uuid) to anon, authenticated;

-- 3. People you have run with: those the host ticked at a run the caller was
--    ticked at or hosted. Same rule as the list on a run: the host, and those
--    who chose to show themselves, and only with a way to say hello.
create function public.run_met()
returns table (name text, instagram text, strava_id bigint, together integer, last_run text)
language sql stable security definer set search_path = public as $$
  with was_there as (
    select j.run_id, j.user_id, false as is_host from run_joins j where j.attended
    union all
    select r.id, r.host_id, true from runs r
    where exists (select 1 from run_joins j where j.run_id = r.id and j.attended)
  )
  select * from (
    select coalesce(nullif(btrim(p.display_name), ''), 'Runner') as name, p.instagram,
      (select s.athlete_id from strava_connections s where s.user_id = p.user_id and not s.revoked) as strava_id,
      count(*)::integer as together, (array_agg(r.title order by r.starts_at desc))[1] as last_run
    from was_there me
    join was_there them on them.run_id = me.run_id and them.user_id <> me.user_id
    join runs r on r.id = me.run_id and r.visibility = 'open' and not r.cancelled
    join profiles p on p.user_id = them.user_id
    where me.user_id = auth.uid() and (them.is_host or p.show_me)
    group by p.user_id, p.display_name, p.instagram
  ) m
  where m.instagram is not null or m.strava_id is not null
  order by m.together desc, m.name
  limit 40
$$;
revoke all on function public.run_met() from public, anon;
grant execute on function public.run_met() to authenticated;
