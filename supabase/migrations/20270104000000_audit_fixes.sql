-- Fixes from the repository audit.

-- 1. Deadline reminders --------------------------------------------------------------
-- A reminder is due for a stretch of days, not on one exact day: the job sends at
-- most 120 a day, and one left over had nowhere to go the next morning, when the
-- gap was 6 days and matched nothing. deadline_notices still allows one of each
-- kind per runner and edition, so a stretch never sends twice.
--   opens      entries opened in the last 3 days and have not closed
--   closes_7d  4 to 7 days left
--   closes_3d  2 or 3 days left
--   closes_1d  the last day
create or replace function private.due_notices(p_today date)
returns table (user_id uuid, email text, edition_id uuid, kind text, unsubscribe_token uuid)
language sql stable security definer set search_path = public as $$
  with due as (
    select e.id as edition_id, e.race_id, 'opens'::text as kind
    from race_editions e
    where e.registration_opens between p_today - 2 and p_today
      and (e.registration_closes is null or e.registration_closes > p_today)
      and e.status <> 'cancelled' and (e.date is null or e.date >= p_today)
    union all
    select e.id, e.race_id,
      case when e.registration_closes - p_today >= 4 then 'closes_7d'
           when e.registration_closes - p_today >= 2 then 'closes_3d'
           else 'closes_1d' end
    from race_editions e
    where e.registration_closes - p_today between 1 and 7 and e.status <> 'cancelled'
  )
  select f.user_id, u.email::text, d.edition_id, d.kind, f.unsubscribe_token
  from due d
  join follows f on f.race_id = d.race_id
  join auth.users u on u.id = f.user_id
  where u.email is not null
    and u.email not like 'athlete-%@strava.runcal.link'
    and not exists (
      select 1 from deadline_notices n
      where n.user_id = f.user_id and n.edition_id = d.edition_id and n.kind = d.kind)
$$;

-- The subject says the days actually left, now that a reminder can go out on any
-- day of its stretch.
create or replace function private.reminder_subject(p_name text, p_kind text, p_opens date, p_closes date, p_today date)
returns text language sql immutable as $$
  select case
    when p_kind = 'opens' and p_opens = p_today then p_name || ' entries open today'
    when p_kind = 'opens' then p_name || ' entries are open'
    when p_closes - p_today <= 1 then p_name || ' entries close tomorrow'
    else p_name || ' entries close in ' || (p_closes - p_today) || ' days' end
$$;

do $$
declare src text;
begin
  select pg_get_functiondef('private.reminder_email(uuid, text, uuid)'::regprocedure) into src;
  src := replace(src,
    $old$subject := case p_kind
    when 'opens' then r.name || ' entries open today'
    when 'closes_7d' then r.name || ' entries close in 7 days'
    when 'closes_3d' then r.name || ' entries close in 3 days'
    else r.name || ' entries close tomorrow' end;$old$,
    $new$subject := private.reminder_subject(r.name, p_kind, r.registration_opens, r.registration_closes,
    coalesce(nullif(current_setting('runcal.today', true), '')::date, (now() at time zone 'Asia/Kolkata')::date));$new$);
  if position('reminder_subject' in src) = 0 then
    raise exception 'reminder_email did not have the expected subject block';
  end if;
  execute src;
end $$;

-- A send the mail service refused for a reason that may pass (too many at once,
-- a fault on its side, or a key that was rotated) goes back in the line.
do $$
declare src text;
begin
  select pg_get_functiondef('private.send_deadline_reminders(date, integer)'::regprocedure) into src;
  src := replace(src, 'r.status_code = 429 or r.status_code >= 500',
                      'r.status_code in (401, 403, 429) or r.status_code >= 500');
  -- The day the job runs for, so the subject counts the days from it.
  src := replace(src, 'for n in select * from private.due_notices(today) limit p_limit loop',
                      'perform set_config(''runcal.today'', today::text, true);
  for n in select * from private.due_notices(today) limit p_limit loop');
  if position('401, 403, 429' in src) = 0 or position('runcal.today' in src) = 0 then
    raise exception 'send_deadline_reminders did not have the expected retry rule';
  end if;
  execute src;
end $$;

-- 2. Strava catch-up sync --------------------------------------------------------------
-- Webhooks bring each new activity in as it is made; this only fills gaps. Once a
-- day, so it never competes with them for Strava's 100 calls in 15 minutes.
select cron.unschedule('strava-sync') where exists (select 1 from cron.job where jobname = 'strava-sync');
select cron.schedule('strava-sync', '15 21 * * *', $$select private.strava_sync_now()$$); -- 02:45 IST

-- 3. Runner pages ------------------------------------------------------------------------
-- A page shows only for a public profile: "Public profile" off means only the
-- runner reads their name and city, page or no page. The runner always sees their own.
do $$
declare src text;
begin
  select pg_get_functiondef('public.runner_page(text)'::regprocedure) into src;
  src := replace(src, 'where p.handle is not null and p.handle = lower(btrim(p_handle))',
    'where p.handle is not null and p.handle = lower(btrim(p_handle))
    and (p.visibility = ''public'' or p.user_id = auth.uid())');
  if position('p.visibility = ''public''' in src) = 0 then
    raise exception 'runner_page did not have the expected where clause';
  end if;
  execute src;
end $$;

-- 4. Open runs ---------------------------------------------------------------------------
-- Visitors read open runs through open_runs, which leaves out who hosts. Reading
-- the table itself gave them every host's id.
revoke select on public.runs from anon;

-- 5. "N going" ---------------------------------------------------------------------------
-- One row per edition, so the build reads every count in one answer instead of
-- one row per city, which ran past the API's 1,000-row page.
create or replace view public.edition_going with (security_invoker = true) as
  select edition_id, sum(going)::integer as going
  from public.edition_city_counts
  group by edition_id;
grant select on public.edition_going to anon, authenticated;

-- 6. Crawler trap ------------------------------------------------------------------------
-- Anyone can call it, so it must not grow without end: a known agent still counts,
-- a new one is kept only while the table is small. The 90-day clean-up runs once a
-- day instead of on every hit.
create index if not exists bot_traps_last_seen on public.bot_traps (last_seen);
create or replace function public.trap_hit(p_user_agent text)
returns void language plpgsql security definer set search_path = public as $$
declare ua text := left(coalesce(p_user_agent, ''), 300);
begin
  update public.bot_traps set hits = hits + 1, last_seen = now() where user_agent = ua;
  if found then return; end if;
  if (select count(*) from (select 1 from public.bot_traps limit 5000) t) >= 5000 then return; end if;
  insert into public.bot_traps (user_agent) values (ua) on conflict (user_agent) do nothing;
end $$;
select cron.unschedule('bot-traps-prune') where exists (select 1 from cron.job where jobname = 'bot-traps-prune');
select cron.schedule('bot-traps-prune', '20 21 * * *', $$delete from public.bot_traps where last_seen < now() - interval '90 days'$$);

-- Quarter goals, the kind of quote a runner wants (grit, calm or any), and
-- names made from an activity's own facts, off until he turns them on.
create or replace function public.strava_prefs_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(p) e
     where case e.key
       when 'quote_kind' then e.value not in ('"any"'::jsonb, '"grit"'::jsonb, '"calm"'::jsonb)
       when 'run' then jsonb_typeof(e.value) <> 'boolean'
       when 'ride' then jsonb_typeof(e.value) <> 'boolean'
       when 'walk' then jsonb_typeof(e.value) <> 'boolean'
       when 'quotes' then jsonb_typeof(e.value) <> 'boolean'
       when 'countdown' then jsonb_typeof(e.value) <> 'boolean'
       when 'moment_names' then jsonb_typeof(e.value) <> 'boolean'
       when 'goal_line' then jsonb_typeof(e.value) <> 'boolean'
       when 'smart_names' then jsonb_typeof(e.value) <> 'boolean'
       else true end)
$$;

create or replace function public.strava_goals_ok(g jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(g) = 'object' and not exists (
    select 1 from jsonb_each(g) s
     where s.key not in ('run', 'ride', 'walk')
        or jsonb_typeof(s.value) <> 'object'
        or exists (
          select 1 from jsonb_each(s.value) t
           where t.key not in ('week_km', 'month_km', 'quarter_km', 'year_km', 'week_count')
              or jsonb_typeof(t.value) <> 'number'
              or (t.value #>> '{}')::numeric <= 0
              or (t.value #>> '{}')::numeric > 50000))
$$;

-- How far back his Strava history has been read. "First half marathon" is only
-- said once all of it is here. Written by the function, never by the runner.
alter table public.strava_connections add column if not exists history_before timestamptz;
alter table public.strava_connections add column if not exists history_complete boolean not null default false;
