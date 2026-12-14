-- Spam guards. The browser has honeypots; these hold even if a bot skips the browser.

-- At most 5 submissions a day and 20 pending at once per account.
create or replace function public.submissions_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.submissions where submitted_by = new.submitted_by and created_at > now() - interval '1 day') >= 5
     or (select count(*) from public.submissions where submitted_by = new.submitted_by and status = 'pending') >= 20 then
    raise exception 'too many submissions, try again tomorrow' using errcode = 'P0429';
  end if;
  if pg_column_size(new.payload) > 8000 then
    raise exception 'submission too large' using errcode = 'P0413';
  end if;
  return new;
end $$;
create trigger submissions_rate_limit before insert on public.submissions
  for each row execute function public.submissions_rate_limit();

-- Nobody follows hundreds of races; a script might.
create or replace function public.follows_rate_limit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.follows where user_id = new.user_id) >= 150 then
    raise exception 'follow limit reached' using errcode = 'P0429';
  end if;
  return new;
end $$;
create trigger follows_rate_limit before insert on public.follows
  for each row execute function public.follows_rate_limit();

-- Links in names and cities are the usual spam payload.
alter table public.profiles add constraint profiles_no_links
  check (display_name !~* '(https?://|www\.|\.(com|net|xyz|ru|io)\b)' and city !~* '(https?://|www\.)');

-- Crawler trap. /trap/ is disallowed in robots.txt and linked only invisibly, so a
-- visit means a bot that ignores robots.txt. Its user agent is logged here; the
-- admin page lists them for the edge block list in lib/bots.js.
create table public.bot_traps (
  user_agent text primary key,
  hits integer not null default 1,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
alter table public.bot_traps enable row level security;
create policy bot_traps_admin_read on public.bot_traps for select using (public.is_admin());
revoke all on public.bot_traps from anon;
grant select on public.bot_traps to authenticated;

create or replace function public.trap_hit(p_user_agent text)
returns void language plpgsql security definer set search_path = public as $$
begin
  insert into public.bot_traps (user_agent) values (left(coalesce(p_user_agent, ''), 300))
  on conflict (user_agent) do update set hits = bot_traps.hits + 1, last_seen = now();
  -- keep the table small
  delete from public.bot_traps where last_seen < now() - interval '90 days';
end $$;
revoke all on function public.trap_hit(text) from public;
grant execute on function public.trap_hit(text) to anon, authenticated;
