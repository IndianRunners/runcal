-- Shakeout runs, volunteers and the cities open runs are hosted in.
--
-- A shakeout is an open run tied to a race. Hosting one opens two weeks
-- before race day and it must happen in those two weeks. It takes the
-- race's city, so destination races get shakeouts too.
-- Every other open run is hosted in one of the big running cities.
-- A runner joins a run to run it, or as a volunteer who helps the host.

alter table public.runs add column if not exists kind text not null default 'run';
alter table public.runs add column if not exists race_slug text references public.races(slug) on delete cascade;
alter table public.runs add column if not exists volunteers int not null default 0;
alter table public.runs drop constraint if exists runs_kind_check;
alter table public.runs add constraint runs_kind_check check (
  (kind = 'run' and race_slug is null)
  or (kind = 'shakeout' and race_slug is not null and visibility = 'open' and not repeats_weekly)
);
create index if not exists runs_race on public.runs (race_slug) where race_slug is not null;

alter table public.run_joins add column if not exists role text not null default 'runner';
alter table public.run_joins drop constraint if exists run_joins_role_check;
alter table public.run_joins add constraint run_joins_role_check check (role in ('runner', 'volunteer'));

-- Kept in step with data/run-cities.json.
create or replace function public.run_cities() returns text[] language sql immutable as $$
  select array['Mumbai', 'New Delhi', 'Bengaluru', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune', 'Ahmedabad']
$$;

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
    new.joined := 0;
    new.volunteers := 0;
  else
    -- only the trigger on run_joins moves the counts; it runs one level down
    if pg_trigger_depth() = 1 then new.joined := old.joined; new.volunteers := old.volunteers; end if;
    new.host_id := old.host_id;
    new.kind := old.kind;
    new.race_slug := old.race_slug;
  end if;

  if new.kind = 'shakeout' then
    if tg_op = 'INSERT' or new.starts_at is distinct from old.starts_at then
      select e.date, r.city into race_day, race_city
      from race_editions e join races r on r.id = e.race_id
      where r.slug = new.race_slug and e.date >= today and e.status in ('scheduled', 'provisional')
      order by e.date limit 1;
      if race_day is null then raise exception 'shakeout: this race has no date yet'; end if;
      if today < race_day - 14 then raise exception 'shakeout: opens two weeks before race day'; end if;
      if run_day > race_day or run_day < race_day - 14 then
        raise exception 'shakeout: must be in the two weeks before race day';
      end if;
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

-- Capacity counts runners. Volunteers never fill a run.
create or replace function public.run_join_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r runs;
begin
  select * into r from runs where id = new.run_id;
  if r.visibility <> 'open' then raise exception 'this run is private'; end if;
  if r.cancelled then raise exception 'this run is cancelled'; end if;
  if r.host_id = new.user_id then raise exception 'you are hosting this run'; end if;
  if public.run_next_at(r) is null then raise exception 'this run is over'; end if;
  if new.role = 'runner' and r.capacity is not null and r.joined - r.volunteers >= r.capacity then
    raise exception 'this run is full';
  end if;
  if (select count(*) from run_joins where user_id = new.user_id) >= 100 then
    raise exception 'too many runs joined';
  end if;
  return new;
end $$;

create or replace function public.run_joined_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update runs set joined = joined + 1, volunteers = volunteers + (new.role = 'volunteer')::int where id = new.run_id;
  else
    update runs set joined = greatest(joined - 1, 0), volunteers = greatest(volunteers - (old.role = 'volunteer')::int, 0)
    where id = old.run_id;
  end if;
  return null;
end $$;

-- Who is coming, now with who is helping. Same rule: names only for the
-- host and for people who joined.
drop function if exists public.run_people(uuid);
create function public.run_people(p_run uuid)
returns table (name text, is_host boolean, role text)
language sql stable security definer set search_path = public as $$
  with r as (select * from runs where id = p_run),
  allowed as (
    select 1 from r where r.host_id = auth.uid()
      or exists (select 1 from run_joins j where j.run_id = p_run and j.user_id = auth.uid())
  )
  select coalesce(nullif(split_part(btrim(p.display_name), ' ', 1), ''), 'Runner'), u.is_host, u.role
  from (
    select r.host_id as user_id, true as is_host, 'runner'::text as role, null::timestamptz as at from r
    union all
    select j.user_id, false, j.role, j.created_at from run_joins j where j.run_id = p_run
  ) u
  left join profiles p on p.user_id = u.user_id
  where exists (select 1 from allowed)
  order by u.is_host desc, u.at
$$;
revoke all on function public.run_people(uuid) from public;
grant execute on function public.run_people(uuid) to anon, authenticated;

-- New columns go last: a view keeps its column order when replaced.
create or replace view public.open_runs as
  select r.id, r.title, public.run_next_at(r) as next_at, r.starts_at, r.duration_min,
         r.repeats_weekly, r.repeat_until, r.city, r.meeting_point, r.map_url,
         r.distance_km, r.pace_from_s, r.pace_to_s, r.capacity, r.joined, r.notes,
         r.kind, r.race_slug, r.volunteers
  from public.runs r
  where r.visibility = 'open' and not r.cancelled and public.run_next_at(r) is not null;

grant insert (kind, race_slug) on public.runs to authenticated;
grant insert (run_id, user_id, role) on public.run_joins to authenticated;
