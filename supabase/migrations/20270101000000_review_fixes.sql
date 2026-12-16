-- Fixes found in review.

-- 1. City counts ------------------------------------------------------------------
-- Deleting an account took every count it was part of down twice: once here, and
-- once more when the delete below fired the trigger on rsvps, which could still
-- see the profile and its city. The rsvps trigger is the one that counts; this
-- one only has to remove the rows while the profile is still there to be read.
create or replace function public.profiles_delete_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  delete from public.rsvps where user_id = old.user_id;
  return old;
end $$;

-- Counts that drifted are put back to what the rows say. Nobody may add or
-- remove an RSVP, or move city, while they are being counted.
do $$
begin
  lock table public.rsvps, public.profiles in share row exclusive mode;
  delete from public.edition_city_counts;
  insert into public.edition_city_counts (edition_id, city, going)
  select r.edition_id, p.city, count(*)
  from public.rsvps r join public.profiles p on p.user_id = r.user_id
  where p.city is not null
  group by 1, 2;
end $$;

-- 2. Reminder emails --------------------------------------------------------------
-- a. An account made through Strava has an address nobody receives mail at
--    (athlete-<id>@strava.runcal.link). Mail to it only bounces, and bounces
--    count against the address every other reminder is sent from.
create or replace function private.due_notices(p_today date)
returns table (user_id uuid, email text, edition_id uuid, kind text, unsubscribe_token uuid)
language sql stable security definer set search_path = public as $$
  with due as (
    select e.id as edition_id, e.race_id, 'opens'::text as kind
    from race_editions e
    where e.registration_opens = p_today and e.status <> 'cancelled' and (e.date is null or e.date >= p_today)
    union all
    select e.id, e.race_id,
      case e.registration_closes - p_today when 7 then 'closes_7d' when 3 then 'closes_3d' else 'closes_1d' end
    from race_editions e
    where e.registration_closes - p_today in (7, 3, 1) and e.status <> 'cancelled'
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

-- b. Which request carried each reminder, so a refusal can be seen afterwards.
alter table public.deadline_notices add column if not exists request_id bigint;

-- c. The job itself.
--    A few at a time: the mail service takes two requests a second and refuses
--    the rest, and every request queued in one run leaves in the same instant.
--    The schedule below calls this once a minute for an hour.
--    A send that was refused for now (too many at once, or a fault on the
--    service's side) goes back in the line for the next run. The key on each
--    request makes a repeat of one that did arrive harmless.
--    The header that promised a one-click unsubscribe is gone: the address it
--    pointed at is a page that unsubscribes in the browser, and a mail service
--    posting to it would have been told nothing while the runner was told it
--    had worked. The link itself stays, in the header and in the mail.
drop function if exists private.send_deadline_reminders(date);
create or replace function private.send_deadline_reminders(p_today date default null, p_limit integer default null)
returns integer language plpgsql security definer set search_path = public, extensions as $$
declare
  today date := coalesce(p_today, (now() at time zone 'Asia/Kolkata')::date);
  provider text := private.setting('provider');
  endpoint text := private.setting('endpoint');
  sender text := private.setting('from');
  key text;
  n record;
  mail jsonb;
  body jsonb;
  headers jsonb := '{"Content-Type": "application/json"}'::jsonb;
  request bigint;
  sent integer := 0;
begin
  if provider = 'resend' then
    select decrypted_secret into key from vault.decrypted_secrets where name = 'resend_api_key';
    if key is null then
      raise warning 'resend_api_key is not in Vault; no reminders sent';
      return 0;
    end if;
    headers := headers || jsonb_build_object('Authorization', 'Bearer ' || key);
  end if;

  -- Checking earlier sends must never stop today's from going out.
  begin
    delete from deadline_notices d using net._http_response r
    where d.request_id = r.id and d.sent_at > now() - interval '2 hours'
      and (r.status_code = 429 or r.status_code >= 500
           or (r.status_code is null and (r.timed_out or r.error_msg is not null)));
  exception when others then
    raise warning 'could not check earlier reminder sends: %', sqlerrm;
  end;

  for n in select * from private.due_notices(today) limit p_limit loop
    mail := private.reminder_email(n.edition_id, n.kind, n.unsubscribe_token);
    if provider = 'mailpit' then
      body := jsonb_build_object(
        'From', jsonb_build_object('Email', substring(sender from '<(.*)>'), 'Name', 'RunCal'),
        'To', jsonb_build_array(jsonb_build_object('Email', n.email)),
        'Subject', mail->>'subject', 'Text', mail->>'text', 'HTML', mail->>'html',
        'Headers', jsonb_build_object('List-Unsubscribe', '<' || (mail->>'unsubscribe') || '>'));
    else
      body := jsonb_build_object(
        'from', sender, 'to', jsonb_build_array(n.email),
        'subject', mail->>'subject', 'text', mail->>'text', 'html', mail->>'html',
        'headers', jsonb_build_object('List-Unsubscribe', '<' || (mail->>'unsubscribe') || '>'));
    end if;
    request := net.http_post(url := endpoint, body := body,
      headers := headers || jsonb_build_object('Idempotency-Key', 'reminder-' || n.user_id || '-' || n.edition_id || '-' || n.kind));
    insert into deadline_notices (user_id, edition_id, kind, request_id)
    values (n.user_id, n.edition_id, n.kind, request)
    on conflict do nothing;
    sent := sent + 1;
  end loop;
  return sent;
end $$;
revoke all on function private.send_deadline_reminders(date, integer) from public, anon, authenticated;

-- 09:00 to 09:59 IST, two reminders a minute.
select cron.unschedule('deadline-reminders') where exists (select 1 from cron.job where jobname = 'deadline-reminders');
select cron.schedule('deadline-reminders', '30-59 3 * * *', $$select private.send_deadline_reminders(null, 2)$$);
select cron.schedule('deadline-reminders-late', '0-29 4 * * *', $$select private.send_deadline_reminders(null, 2)$$);

-- 3. Organiser corrections ----------------------------------------------------------
-- a. A correction whose date matched no edition changed nothing and was still
--    marked approved. It now says so, and a correction for an edition whose
--    date is not announced yet finds that edition.
-- b. Every database deploy reloads the seed, which put the old value back over
--    an approved correction. The edition now remembers which of its fields an
--    organiser set, and the seed leaves those alone.
alter table public.race_editions add column if not exists organiser_set text[] not null default '{}';

create or replace function public.approve_submission(p_id uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s public.submissions;
  v_race uuid;
  v_slug text;
  v_date date;
  p jsonb;
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  select * into s from public.submissions where id = p_id for update;
  if s.id is null or s.status <> 'pending' then raise exception 'not a pending submission'; end if;
  p := s.payload;

  if s.kind = 'claim' then
    update public.races set claimed_by = s.submitted_by, updated_at = now() where id = s.race_id;
    v_race := s.race_id;
  elsif s.kind = 'new' then
    v_slug := coalesce(nullif(p->>'slug', ''),
      trim(both '-' from regexp_replace(lower(p->>'name'), '[^a-z0-9]+', '-', 'g')));
    insert into public.races (slug, name, city, state, organiser, official_url, claimed_by)
    values (v_slug, p->>'name', p->>'city', p->>'state', p->>'organiser', p->>'official_url',
            case when (p->>'is_organiser')::boolean then s.submitted_by end)
    returning id into v_race;
    insert into public.race_editions (race_id, date, distances, entry_price, venue,
      registration_opens, registration_closes, source_url, source_label, verified_on)
    values (v_race, (p->>'date')::date,
      coalesce(array(select jsonb_array_elements_text(p->'distances')), '{}'),
      coalesce(p->'entry_price', '{}'::jsonb), p->>'venue',
      (p->>'registration_opens')::date, (p->>'registration_closes')::date,
      p->>'official_url', 'Organiser submission', current_date);
  elsif s.kind = 'update' then
    v_race := s.race_id;
    v_date := nullif(p->>'date', '')::date;
    update public.race_editions e set
      entry_price = coalesce(p->'entry_price', e.entry_price),
      registration_opens = coalesce((p->>'registration_opens')::date, e.registration_opens),
      registration_closes = coalesce((p->>'registration_closes')::date, e.registration_closes),
      results_url = coalesce(p->>'results_url', e.results_url),
      venue = coalesce(p->>'venue', e.venue),
      organiser_set = array(
        select distinct k from unnest(e.organiser_set || array(
          select f from unnest(array['entry_price', 'registration_opens', 'registration_closes', 'results_url', 'venue']) f
          where p->>f is not null)) k order by k),
      updated_at = now()
    where e.race_id = v_race and e.date is not distinct from v_date;
    if not found then raise exception 'no edition of this race has that date: nothing was changed'; end if;
  end if;

  update public.submissions set status = 'approved', review_note = p_note, reviewed_at = now()
  where id = p_id;
  return v_race;
end $$;

-- 4. Hosted runs --------------------------------------------------------------------
-- Attendance is ticked only after a run has started. A host could step around
-- that by moving a run that had not started into the past, ticking, and moving
-- it back. A run that has not started can now only move to another time that
-- has not passed, and an open one-off run cannot be posted as already under way.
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

-- 5. The Strava function's key ------------------------------------------------------
-- The function reads these tables with the service key to find a runner's next
-- race, the runs they joined and their name. An earlier migration had to grant
-- that key its own Strava tables because the project does not hand out access
-- to new tables by itself; the same holds here, and without the grant every one
-- of these reads comes back empty without a word. Harmless where it already holds.
grant select on public.rsvps, public.race_editions, public.races, public.follows,
  public.runs, public.run_joins, public.admins to service_role;
grant select, insert on public.profiles to service_role;

-- 6. Housekeeping -------------------------------------------------------------------
-- The webhook log keeps whole Strava events and nothing ever removed one. A
-- month is long enough to explain a write that did not happen.
select cron.unschedule('strava-webhook-log-prune') where exists (select 1 from cron.job where jobname = 'strava-webhook-log-prune');
select cron.schedule('strava-webhook-log-prune', '40 20 * * *',
  $$delete from public.strava_webhook_log where received_at < now() - interval '30 days'$$);
-- The scheduler writes a line for every run of every job, and the reminder job
-- now runs sixty times a day.
select cron.unschedule('cron-log-prune') where exists (select 1 from cron.job where jobname = 'cron-log-prune');
select cron.schedule('cron-log-prune', '10 21 * * *',
  $$delete from cron.job_run_details where end_time < now() - interval '14 days'$$);

-- 7. Strava sign-up -----------------------------------------------------------------
-- A runner who signs up with Strava gets an account under an address derived
-- from their athlete id. Anyone could register that address by hand first and
-- wait for the runner to arrive. The function now marks the accounts it made
-- itself (in the part of the account only the server can write), and before it
-- reuses one without the mark it ends every session on it here and replaces
-- its password, so whoever was waiting is signed out.
create or replace function public.strava_reset_sessions(p_user uuid) returns void
language sql security definer set search_path = public as $$
  delete from auth.sessions where user_id = p_user
$$;
revoke all on function public.strava_reset_sessions(uuid) from public, anon, authenticated;
grant execute on function public.strava_reset_sessions(uuid) to service_role;

-- Accounts with a live connection under their own derived address were made by
-- the function: mark them, so nothing changes for those runners.
do $$
begin
  update auth.users u
  set raw_app_meta_data = coalesce(u.raw_app_meta_data, '{}'::jsonb) || jsonb_build_object('strava_athlete_id', c.athlete_id)
  from public.strava_connections c
  where c.user_id = u.id and u.email = 'athlete-' || c.athlete_id || '@strava.runcal.link';
exception when others then
  raise warning 'could not mark Strava accounts: %', sqlerrm;
end $$;
