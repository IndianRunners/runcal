-- Daily runs: runners log their own runs, private by default, and can open
-- one up as a group run others join. Weekly runs repeat from starts_at.
-- Each runner gets a private calendar feed of the runs they host or joined.

create table if not exists public.runs (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 80),
  starts_at timestamptz not null,
  duration_min smallint not null default 60 check (duration_min between 10 and 600),
  repeats_weekly boolean not null default false,
  repeat_until date,
  city text check (city is null or char_length(city) <= 60),
  meeting_point text check (meeting_point is null or char_length(meeting_point) <= 120),
  map_url text check (
    map_url is null or map_url ~* '^https://((www\.)?google\.[a-z.]+/maps|maps\.google\.[a-z.]+/|maps\.app\.goo\.gl/|goo\.gl/maps/|(www\.)?openstreetmap\.org/)'
  ),
  distance_km numeric(5,1) check (distance_km is null or distance_km between 0.5 and 200),
  pace_from_s smallint check (pace_from_s is null or pace_from_s between 150 and 1200),
  pace_to_s smallint check (pace_to_s is null or pace_to_s between 150 and 1200),
  visibility text not null default 'private' check (visibility in ('private', 'open')),
  capacity smallint check (capacity is null or capacity between 2 and 500),
  notes text check (notes is null or char_length(notes) <= 500),
  cancelled boolean not null default false,
  joined int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (pace_from_s is null or pace_to_s is null or pace_from_s <= pace_to_s),
  check (repeat_until is null or repeats_weekly),
  -- an open run needs a place to meet
  check (visibility = 'private' or meeting_point is not null),
  -- no links in free text: the map link has its own checked field
  check (coalesce(title, '') || ' ' || coalesce(notes, '') || ' ' || coalesce(meeting_point, '') !~* '(https?://|www\.|\.(com|in|net|org|xyz|io|ru)\y)')
);
create index if not exists runs_host on public.runs (host_id);
create index if not exists runs_open on public.runs (starts_at) where visibility = 'open' and not cancelled;

create table if not exists public.run_joins (
  run_id uuid not null references public.runs(id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (run_id, user_id)
);
create index if not exists run_joins_user on public.run_joins (user_id);

create table if not exists public.calendar_tokens (
  user_id uuid primary key references auth.users(id) on delete cascade,
  token uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

-- The next time a run happens, at or after p_now. Null once a weekly run has
-- passed its last date, or a one-off run is over.
create or replace function public.run_next_at(r public.runs, p_now timestamptz default now())
returns timestamptz language sql stable as $$
  with n as (
    select case
      when not r.repeats_weekly then r.starts_at
      when r.starts_at + make_interval(mins => r.duration_min) >= p_now then r.starts_at
      else r.starts_at + interval '7 days' * ceil(extract(epoch from (p_now - r.starts_at - make_interval(mins => r.duration_min))) / 604800.0)
    end as at
  )
  select case
    when n.at + make_interval(mins => r.duration_min) < p_now then null
    when r.repeat_until is not null and (n.at at time zone 'Asia/Kolkata')::date > r.repeat_until then null
    else n.at end
  from n
$$;

-- Helpers for policies. security definer so the policies on runs and
-- run_joins do not recurse into each other.
create or replace function public.run_is_visible(p_run uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from runs r where r.id = p_run
      and (r.visibility = 'open' or r.host_id = auth.uid()
           or exists (select 1 from run_joins j where j.run_id = r.id and j.user_id = auth.uid()))
  )
$$;

create or replace function public.run_i_joined(p_run uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from run_joins where run_id = p_run and user_id = auth.uid())
$$;

create or replace function public.run_is_host(p_run uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from runs where id = p_run and host_id = auth.uid())
$$;

alter table public.runs enable row level security;
alter table public.run_joins enable row level security;
alter table public.calendar_tokens enable row level security;

drop policy if exists "runs readable when open, hosted or joined" on public.runs;
create policy "runs readable when open, hosted or joined" on public.runs for select
  using (visibility = 'open' or host_id = auth.uid() or public.run_i_joined(id));
drop policy if exists "hosts add runs" on public.runs;
create policy "hosts add runs" on public.runs for insert to authenticated with check (host_id = auth.uid());
drop policy if exists "hosts edit runs" on public.runs;
create policy "hosts edit runs" on public.runs for update to authenticated
  using (host_id = auth.uid()) with check (host_id = auth.uid());
drop policy if exists "hosts delete runs" on public.runs;
create policy "hosts delete runs" on public.runs for delete to authenticated using (host_id = auth.uid());

-- A join row is seen by the runner who joined and the host. Everyone else
-- sees only the count on the run.
drop policy if exists "joins seen by runner and host" on public.run_joins;
create policy "joins seen by runner and host" on public.run_joins for select to authenticated
  using (user_id = auth.uid() or public.run_is_host(run_id));
drop policy if exists "runners join open runs" on public.run_joins;
create policy "runners join open runs" on public.run_joins for insert to authenticated
  with check (user_id = auth.uid() and public.run_is_visible(run_id));
drop policy if exists "runners leave, hosts remove" on public.run_joins;
create policy "runners leave, hosts remove" on public.run_joins for delete to authenticated
  using (user_id = auth.uid() or public.run_is_host(run_id));

drop policy if exists "own calendar token" on public.calendar_tokens;
create policy "own calendar token" on public.calendar_tokens for select to authenticated using (user_id = auth.uid());

-- Joining: only open, live runs with room, and not your own.
create or replace function public.run_join_guard() returns trigger
language plpgsql security definer set search_path = public as $$
declare r runs;
begin
  select * into r from runs where id = new.run_id;
  if r.visibility <> 'open' then raise exception 'this run is private'; end if;
  if r.cancelled then raise exception 'this run is cancelled'; end if;
  if r.host_id = new.user_id then raise exception 'you are hosting this run'; end if;
  if public.run_next_at(r) is null then raise exception 'this run is over'; end if;
  if r.capacity is not null and r.joined >= r.capacity then raise exception 'this run is full'; end if;
  if (select count(*) from run_joins where user_id = new.user_id) >= 100 then
    raise exception 'too many runs joined';
  end if;
  return new;
end $$;
drop trigger if exists run_join_guard on public.run_joins;
create trigger run_join_guard before insert on public.run_joins
  for each row execute function public.run_join_guard();

create or replace function public.run_joined_count() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then update runs set joined = joined + 1 where id = new.run_id;
  else update runs set joined = greatest(joined - 1, 0) where id = old.run_id;
  end if;
  return null;
end $$;
drop trigger if exists run_joined_count on public.run_joins;
create trigger run_joined_count after insert or delete on public.run_joins
  for each row execute function public.run_joined_count();

-- Spam guards: a runner hosts at most 10 new runs a day and 40 live ones.
create or replace function public.run_host_guard() returns trigger
language plpgsql security definer set search_path = public as $$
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
  else
    -- only the trigger on run_joins moves the count; it runs one level down
    if pg_trigger_depth() = 1 then new.joined := old.joined; end if;
    new.host_id := old.host_id;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists run_host_guard on public.runs;
create trigger run_host_guard before insert or update on public.runs
  for each row execute function public.run_host_guard();

-- Who is coming: first names for the host and for runners who joined;
-- nobody else gets names, only the count on the run.
create or replace function public.run_people(p_run uuid)
returns table (name text, is_host boolean)
language sql stable security definer set search_path = public as $$
  with r as (select * from runs where id = p_run),
  allowed as (
    select 1 from r where r.host_id = auth.uid()
      or exists (select 1 from run_joins j where j.run_id = p_run and j.user_id = auth.uid())
  )
  select coalesce(nullif(split_part(btrim(p.display_name), ' ', 1), ''), 'Runner'), u.is_host
  from (
    select r.host_id as user_id, true as is_host, null::timestamptz as at from r
    union all
    select j.user_id, false, j.created_at from run_joins j where j.run_id = p_run
  ) u
  left join profiles p on p.user_id = u.user_id
  where exists (select 1 from allowed)
  order by u.is_host desc, u.at
$$;

-- The host's first name on an open run, if their profile is public.
create or replace function public.run_host_name(p_run uuid)
returns text language sql stable security definer set search_path = public as $$
  select nullif(split_part(btrim(p.display_name), ' ', 1), '')
  from runs r join profiles p on p.user_id = r.host_id
  where r.id = p_run and (r.visibility = 'open' or r.host_id = auth.uid())
    and (p.visibility = 'public' or p.user_id = auth.uid())
$$;

-- Open runs coming up, for the public list. Meeting points are public places
-- the host chose to share.
create or replace view public.open_runs as
  select r.id, r.title, public.run_next_at(r) as next_at, r.starts_at, r.duration_min,
         r.repeats_weekly, r.repeat_until, r.city, r.meeting_point, r.map_url,
         r.distance_km, r.pace_from_s, r.pace_to_s, r.capacity, r.joined, r.notes
  from public.runs r
  where r.visibility = 'open' and not r.cancelled and public.run_next_at(r) is not null;

-- Private calendar feed.
create or replace function public.my_calendar_token(p_reset boolean default false)
returns uuid language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if p_reset then delete from calendar_tokens where user_id = auth.uid(); end if;
  insert into calendar_tokens (user_id) values (auth.uid()) on conflict (user_id) do nothing;
  select token into t from calendar_tokens where user_id = auth.uid();
  return t;
end $$;

-- PostgREST serves a function returning the "*/*" domain as is, whatever the
-- client asks for; the function sets the content type itself.
do $$ begin
  if not exists (select 1 from pg_type where typname = '*/*') then
    create domain "*/*" as bytea;
  end if;
end $$;

create or replace function private.ics_text(v text) returns text language sql immutable as $$
  select replace(replace(replace(replace(replace(coalesce(v, ''), '\', '\\'), ';', '\;'), ',', '\,'), chr(13), ''), chr(10), '\n')
$$;

create or replace function private.ics_utc(t timestamptz) returns text language sql immutable as $$
  select to_char(t at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"')
$$;

-- Fold at 75 octets (RFC 5545). Multi-byte characters are kept whole.
create or replace function private.ics_fold(line text) returns text language plpgsql immutable as $$
declare out text := ''; rest text := line; n int;
begin
  while octet_length(rest) > 75 loop
    n := 74;
    while octet_length(left(rest, n)) > 74 loop n := n - 1; end loop;
    out := out || left(rest, n) || E'\r\n';
    rest := ' ' || substr(rest, n + 1);
  end loop;
  return out || rest;
end $$;

-- Calendar apps cannot send headers, so the API key rides in the query
-- string and arrives here as an argument. It is not used.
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
      r.notes, case when r.visibility = 'open' then site || '/runs/run/?id=' || r.id end)));
    if r.visibility = 'open' then lines := lines || ('URL:' || site || '/runs/run/?id=' || r.id); end if;
    lines := lines || array['END:VEVENT'];
  end loop;
  lines := lines || array['END:VCALENDAR'];
  perform set_config('response.headers',
    '[{"Content-Type": "text/calendar; charset=utf-8"}, {"Cache-Control": "private, max-age=900"}]', true);
  return convert_to((select string_agg(private.ics_fold(l), E'\r\n') from unnest(lines) l) || E'\r\n', 'UTF8');
end $$;

-- Grants. Supabase grants everything on new tables by default; start from
-- nothing so hosts cannot write joined, host_id or timestamps directly.
revoke all on public.runs, public.run_joins, public.calendar_tokens, public.open_runs from anon, authenticated;
grant select on public.runs to anon, authenticated;
grant insert (title, starts_at, duration_min, repeats_weekly, repeat_until, city, meeting_point, map_url,
              distance_km, pace_from_s, pace_to_s, visibility, capacity, notes)
  on public.runs to authenticated;
grant update (title, starts_at, duration_min, repeats_weekly, repeat_until, city, meeting_point, map_url,
              distance_km, pace_from_s, pace_to_s, visibility, capacity, notes, cancelled)
  on public.runs to authenticated;
grant delete on public.runs to authenticated;
grant select, insert, delete on public.run_joins to authenticated;
grant select on public.calendar_tokens to authenticated;
grant select on public.open_runs to anon, authenticated;
revoke all on function public.run_people(uuid) from public;
grant execute on function public.run_people(uuid) to anon, authenticated;
grant execute on function public.run_host_name(uuid) to anon, authenticated;
revoke all on function public.my_calendar_token(boolean) from public, anon;
grant execute on function public.my_calendar_token(boolean) to authenticated;
grant execute on function public.run_feed(uuid, text) to anon, authenticated;
