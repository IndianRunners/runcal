-- Deadline reminders, sent from the database.
--
-- pg_cron runs private.send_deadline_reminders() once a day at 09:00 IST. It finds
-- every follower of a race whose registration opens today or closes in 7, 3 or 1
-- days, posts one email each through pg_net, and logs it in deadline_notices so
-- nobody gets the same email twice. Free tier only: pg_cron, pg_net and Vault are
-- part of every Supabase project, and Resend's free plan covers the sending.
--
-- One-time setup on the hosted project (SQL editor):
--   select vault.create_secret('re_...', 'resend_api_key');
--   update private.settings set value = 'RunCal <reminders@runcal.link>' where key = 'from';

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.settings (key text primary key, value text not null);
insert into private.settings (key, value) values
  ('site_url', 'https://runcal.link'),
  ('from', 'RunCal <reminders@runcal.link>'),
  -- resend: https://api.resend.com/emails with the Vault key
  -- mailpit: the local stack's mail catcher, for tests
  ('provider', 'resend'),
  ('endpoint', 'https://api.resend.com/emails');

create or replace function private.setting(k text) returns text
language sql stable as $$ select value from private.settings where key = k $$;

-- Who should hear what on a given day (IST).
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
    and not exists (
      select 1 from deadline_notices n
      where n.user_id = f.user_id and n.edition_id = d.edition_id and n.kind = d.kind)
$$;

create or replace function private.reminder_email(p_edition uuid, p_kind text, p_token uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  r record;
  site text := private.setting('site_url');
  subject text;
  lead text;
  page text;
  unsub text;
  enroll text;
  race_day text;
begin
  select ra.name, ra.slug, ra.official_url, e.date, e.registration_closes, e.registration_opens,
         e.registration_note
    into r
  from race_editions e join races ra on ra.id = e.race_id where e.id = p_edition;

  subject := case p_kind
    when 'opens' then r.name || ' entries open today'
    when 'closes_7d' then r.name || ' entries close in 7 days'
    when 'closes_3d' then r.name || ' entries close in 3 days'
    else r.name || ' entries close tomorrow' end;
  lead := case p_kind
    when 'opens' then 'Registration for ' || r.name || ' opens today.'
    else 'Registration for ' || r.name || ' closes on ' || to_char(r.registration_closes, 'FMDay, FMDD Mon YYYY') || '.' end;
  page := site || '/race/' || r.slug || '/';
  unsub := site || '/unsubscribe/?t=' || p_token;
  enroll := coalesce(r.official_url, page);
  race_day := coalesce(to_char(r.date, 'FMDay, FMDD Mon YYYY'), 'date to be announced');

  return jsonb_build_object(
    'subject', subject,
    'text', lead || E'\n\nRace day: ' || race_day ||
      coalesce(E'\n' || r.registration_note, '') ||
      E'\n\nRegister: ' || enroll || E'\nRace page: ' || page ||
      E'\n\nYou follow this race on RunCal. Stop these emails: ' || unsub,
    'html',
      '<div style="font:15px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;color:#14161a;max-width:520px">' ||
      '<p style="font-size:18px;font-weight:600;margin:0 0 12px">' || subject || '</p>' ||
      '<p style="margin:0 0 8px">' || lead || '</p>' ||
      '<p style="margin:0 0 20px;color:#5b616b">Race day: ' || race_day ||
      coalesce('<br>' || r.registration_note, '') || '</p>' ||
      '<p style="margin:0 0 24px"><a href="' || enroll || '" style="background:#e4572e;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">Register</a>' ||
      '&nbsp;&nbsp;<a href="' || page || '" style="color:#14161a">Race page</a></p>' ||
      '<p style="font-size:12px;color:#8a9099">You follow ' || r.name || ' on RunCal. <a href="' || unsub || '" style="color:#8a9099">Stop these emails</a>.</p></div>',
    'unsubscribe', unsub
  );
end $$;

create or replace function private.send_deadline_reminders(p_today date default null)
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

  for n in select * from private.due_notices(today) loop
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
        'headers', jsonb_build_object(
          'List-Unsubscribe', '<' || (mail->>'unsubscribe') || '>',
          'List-Unsubscribe-Post', 'List-Unsubscribe=One-Click'));
    end if;
    perform net.http_post(url := endpoint, body := body, headers := headers);
    insert into deadline_notices (user_id, edition_id, kind) values (n.user_id, n.edition_id, n.kind)
    on conflict do nothing;
    sent := sent + 1;
  end loop;
  return sent;
end $$;
revoke all on function private.send_deadline_reminders(date) from public, anon, authenticated;

-- One-click unsubscribe from the link in every email. The token is the only key.
create or replace function public.unsubscribe(p_token uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  delete from follows f using races r
  where f.unsubscribe_token = p_token and r.id = f.race_id
  returning r.name into v_name;
  return v_name;
end $$;
revoke all on function public.unsubscribe(uuid) from public;
grant execute on function public.unsubscribe(uuid) to anon, authenticated;

-- Upcoming deadlines for the signed-in user's followed races (account page).
-- Plain RLS on follows already limits it to the caller.

-- 09:00 IST every day.
select cron.schedule('deadline-reminders', '30 3 * * *', $$select private.send_deadline_reminders()$$);
