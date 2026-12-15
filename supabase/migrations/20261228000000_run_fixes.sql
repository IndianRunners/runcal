-- Fixes found in review.

-- 1. Joining: the run row is locked while its places are counted, so two
--    runners cannot both take the last place. The limit on joins counts runs
--    still to come, not every run a runner has ever joined.
create or replace function public.run_join_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r runs;
begin
  select * into r from runs where id = new.run_id for update;
  if r.visibility <> 'open' then raise exception 'this run is private'; end if;
  if r.cancelled then raise exception 'this run is cancelled'; end if;
  if r.host_id = new.user_id then raise exception 'you are hosting this run'; end if;
  if public.run_next_at(r) is null then raise exception 'this run is over'; end if;
  if new.role = 'runner' and r.capacity is not null and r.joined - r.volunteers >= r.capacity then
    raise exception 'this run is full';
  end if;
  if (select count(*) from run_joins j join runs x on x.id = j.run_id
      where j.user_id = new.user_id and public.run_next_at(x) is not null) >= 100 then
    raise exception 'too many runs joined';
  end if;
  return new;
end $$;

-- 2. Attendance is ticked after the run has started, never before.
create or replace function public.run_attended_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.attended is distinct from old.attended
     and (select starts_at from runs where id = new.run_id) > now() then
    raise exception 'this run has not started';
  end if;
  return new;
end $$;
drop trigger if exists run_attended_guard on public.run_joins;
create trigger run_attended_guard before update on public.run_joins
  for each row execute function public.run_attended_guard();

-- 3. A hosted run counts on a runner's page once somebody was ticked at it.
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
    'ran_together', (select count(*) from run_joins j where j.user_id = p.user_id and j.attended),
    'hosted', (select count(*) from runs x where x.host_id = p.user_id and x.visibility = 'open'
               and not x.cancelled and x.starts_at < now()
               and exists (select 1 from run_joins j where j.run_id = x.id and j.attended))
  )
  from profiles p
  where p.handle is not null and p.handle = lower(btrim(p_handle))
$$;

-- 4. Calendar feed: runs link to the page that exists.
create or replace function public.run_feed(token uuid, apikey text default null)
returns "*/*" language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid;
  site text := coalesce((select value from private.settings where key = 'site_url'), 'https://runcal.link');
  lines text[] := array['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//RunCal//runcal.link//EN',
    'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:RunCal runs', 'X-WR-TIMEZONE:Asia/Kolkata',
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  r record;
  stamp text := private.ics_utc(now());
begin
  select user_id into uid from calendar_tokens where calendar_tokens.token = run_feed.token;
  if uid is null then raise exception 'unknown calendar' using errcode = 'P0002'; end if;
  for r in
    select x.*, (x.host_id = uid) as hosting from runs x
    where not x.cancelled
      and (x.host_id = uid or exists (select 1 from run_joins j where j.run_id = x.id and j.user_id = uid))
      and (x.repeats_weekly or x.starts_at > now() - interval '60 days')
  loop
    lines := lines || array[
      'BEGIN:VEVENT', 'UID:run-' || r.id || '@runcal.link', 'DTSTAMP:' || stamp,
      'DTSTART:' || private.ics_utc(r.starts_at),
      'DTEND:' || private.ics_utc(r.starts_at + make_interval(mins => r.duration_min)),
      'SUMMARY:' || private.ics_text(r.title)
    ];
    if r.repeats_weekly then
      lines := lines || ('RRULE:FREQ=WEEKLY' || coalesce(';UNTIL=' || to_char(r.repeat_until, 'YYYYMMDD') || 'T235959Z', ''));
    end if;
    if r.meeting_point is not null then
      lines := lines || ('LOCATION:' || private.ics_text(concat_ws(', ', r.meeting_point, r.city)));
    end if;
    lines := lines || ('DESCRIPTION:' || private.ics_text(concat_ws(E'\n',
      case when r.distance_km is not null then r.distance_km || ' km' end,
      case when r.pace_from_s is not null then 'Pace ' || (r.pace_from_s / 60) || ':' || lpad((r.pace_from_s % 60)::text, 2, '0')
        || coalesce('–' || (r.pace_to_s / 60) || ':' || lpad((r.pace_to_s % 60)::text, 2, '0'), '') || ' /km' end,
      r.notes, case when r.visibility = 'open' then site || '/runs/?run=' || r.id end)));
    if r.visibility = 'open' then lines := lines || ('URL:' || site || '/runs/?run=' || r.id); end if;
    lines := lines || array['END:VEVENT'];
  end loop;
  lines := lines || array['END:VCALENDAR'];
  perform set_config('response.headers',
    '[{"Content-Type": "text/calendar; charset=utf-8"}, {"Cache-Control": "private, max-age=900"}]', true);
  return convert_to((select string_agg(private.ics_fold(l), E'\r\n') from unnest(lines) l) || E'\r\n', 'UTF8');
end $$;
