-- Profiles, reminders and housekeeping, from a review of the whole site.

-- 1. A profile is read by its owner only. What others may see comes from the
--    functions, which check Show me; the open read let any signed-in runner list
--    the Instagram of everyone with a public page, whatever Show me said.
drop policy if exists profiles_read_public_or_own on public.profiles;
create policy profiles_read_own on public.profiles for select using (user_id = auth.uid());

-- 2. Reminders: never to an address we made up for a Strava, COROS or Garmin
--    sign-in, and the entries closing soonest go first when a day has more than
--    the sending limit.
create or replace function private.due_notices(p_today date)
returns table(user_id uuid, email text, edition_id uuid, kind text, unsubscribe_token uuid)
language sql stable security definer set search_path = public as $$
  with due as (
    select e.id as edition_id, e.race_id, 'opens'::text as kind, null::date as closes
    from race_editions e
    where e.registration_opens between p_today - 2 and p_today
      and (e.registration_closes is null or e.registration_closes > p_today)
      and e.status <> 'cancelled' and (e.date is null or e.date >= p_today)
    union all
    select e.id, e.race_id,
      case when e.registration_closes - p_today >= 4 then 'closes_7d'
           when e.registration_closes - p_today >= 2 then 'closes_3d'
           else 'closes_1d' end,
      e.registration_closes
    from race_editions e
    where e.registration_closes - p_today between 1 and 7 and e.status <> 'cancelled'
  )
  select f.user_id, u.email::text, d.edition_id, d.kind, f.unsubscribe_token
  from due d
  join follows f on f.race_id = d.race_id
  join auth.users u on u.id = f.user_id
  where u.email is not null
    and u.email not like '%.runcal.link'
    and not exists (
      select 1 from deadline_notices n
      where n.user_id = f.user_id and n.edition_id = d.edition_id and n.kind = d.kind)
  order by d.closes nulls last
$$;

-- 3. People you've run with: start from the caller's own runs, not from everyone's.
create or replace function public.run_met()
returns table(name text, instagram text, strava_id bigint, together integer, last_run text)
language sql stable security definer set search_path = public as $$
  with mine as (
    select j.run_id as id from run_joins j where j.user_id = auth.uid() and j.attended
    union
    select r.id from runs r where r.host_id = auth.uid()
  ), them as (
    select j.run_id, j.user_id, false as is_host from mine join run_joins j on j.run_id = mine.id where j.attended
    union all
    select r.id, r.host_id, true from mine join runs r on r.id = mine.id
    where exists (select 1 from run_joins j where j.run_id = r.id and j.attended)
  )
  select * from (
    select coalesce(nullif(btrim(p.display_name), ''), 'Runner') as name, p.instagram,
      (select s.athlete_id from strava_connections s where s.user_id = p.user_id and not s.revoked) as strava_id,
      count(*)::integer as together, (array_agg(r.title order by r.starts_at desc))[1] as last_run
    from them
    join runs r on r.id = them.run_id and r.visibility = 'open' and not r.cancelled
    join profiles p on p.user_id = them.user_id
    where them.user_id <> auth.uid() and (them.is_host or p.show_me)
    group by p.user_id, p.display_name, p.instagram
  ) m
  where m.instagram is not null or m.strava_id is not null
  order by m.together desc, m.name
  limit 40
$$;

-- 4. Disconnecting deletes an athlete's events by owner.
create index if not exists strava_webhook_log_owner on public.strava_webhook_log (owner_id);
-- The unique index on garmin_user_id already does this one's work.
drop index if exists public.garmin_connections_user_idx;
-- Sign-ins that were started and never finished.
select cron.schedule('oauth-states-prune', '25 21 * * *', $$
  delete from public.strava_oauth_states where created_at < now() - interval '1 day';
  delete from public.coros_oauth_states where created_at < now() - interval '1 day';
  delete from public.garmin_oauth_states where created_at < now() - interval '1 day'
$$);
