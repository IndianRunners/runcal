-- Shakeout runs are for flagship races only: the ones runners travel for.
-- The flag is set from data/flagship.json by the seed, like the rest of a race.

alter table public.races add column if not exists flagship boolean not null default false;
update public.races set flagship = slug = any (array[
  'tata-mumbai-marathon', 'indianoil-wnc-navy-half-marathon', 'vedanta-delhi-half-marathon', 'cognizant-new-delhi-marathon', 'indian-navy-half-marathon-delhi', 'tcs-world-10k-bengaluru', 'wipro-bengaluru-marathon', 'tata-steel-world-25k-kolkata', 'nmdc-hyderabad-marathon', 'bajaj-pune-marathon', 'freshworks-chennai-marathon', 'adani-ahmedabad-marathon', 'ladakh-marathon', 'kashmir-marathon', 'pangong-frozen-lake-marathon'
]);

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
