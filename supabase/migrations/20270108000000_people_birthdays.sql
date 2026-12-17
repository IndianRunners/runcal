-- People going: name, Strava and Instagram, seen by others going.
-- Hosts of open runs need Strava and Instagram. A private birthday and a birthday goal.

-- 1. Instagram on the profile, and a switch to stay off the lists (on by default).
alter table public.profiles
  add column instagram text check (instagram ~ '^[a-z0-9._]{1,30}$'),
  add column show_me boolean not null default true;

-- 2. The birthday lives apart from the profile: public profiles are readable by
-- anyone, a birth date never is. Only its owner reads or writes it.
create table public.profile_private (
  user_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
  birthday date check (birthday >= date '1920-01-01' and birthday <= date '2021-12-31'),
  bday_goal text check (bday_goal in ('age', 'date', 'streak', 'month')),
  updated_at timestamptz not null default now()
);
alter table public.profile_private enable row level security;
create policy profile_private_own on public.profile_private for all using (user_id = auth.uid()) with check (user_id = auth.uid());
revoke all on public.profile_private from anon;
grant select, insert, update, delete on public.profile_private to authenticated;

-- 3. Who is going to a race, for people who are going to it themselves.
create function public.race_people(p_edition uuid)
returns table (name text, city text, handle text, instagram text, strava_id bigint, distance text, is_me boolean)
language sql stable security definer set search_path = public as $$
  select p.display_name, p.city, case when p.visibility = 'public' then p.handle end, p.instagram,
    (select s.athlete_id from strava_connections s where s.user_id = r.user_id and not s.revoked),
    r.distance, r.user_id = auth.uid()
  from rsvps r join profiles p on p.user_id = r.user_id
  where r.edition_id = p_edition
    and exists (select 1 from rsvps m where m.edition_id = p_edition and m.user_id = auth.uid())
    and (p.show_me or r.user_id = auth.uid())
  order by r.user_id = auth.uid() desc, r.created_at
  limit 500
$$;
revoke all on function public.race_people(uuid) from public, anon;
grant execute on function public.race_people(uuid) to authenticated;

-- 4. Who is coming to a run: the same people as before (host and joiners see it),
-- now with Strava and Instagram. The host is always listed; others can hide.
drop function if exists public.run_people(uuid);
create function public.run_people(p_run uuid)
returns table (name text, is_host boolean, role text, instagram text, strava_id bigint)
language sql stable security definer set search_path = public as $$
  with r as (select * from runs where id = p_run),
  allowed as (
    select 1 from r where r.host_id = auth.uid()
      or exists (select 1 from run_joins j where j.run_id = p_run and j.user_id = auth.uid())
  )
  select coalesce(nullif(btrim(p.display_name), ''), 'Runner'), u.is_host, u.role, p.instagram,
    (select s.athlete_id from strava_connections s where s.user_id = u.user_id and not s.revoked)
  from (
    select r.host_id as user_id, true as is_host, 'runner'::text as role, null::timestamptz as at from r
    union all
    select j.user_id, false, j.role, j.created_at from run_joins j where j.run_id = p_run
  ) u
  left join profiles p on p.user_id = u.user_id
  where exists (select 1 from allowed)
    and (u.is_host or coalesce(p.show_me, true) or u.user_id = auth.uid())
  order by u.is_host desc, u.at
$$;
revoke all on function public.run_people(uuid) from public;
grant execute on function public.run_people(uuid) to anon, authenticated;

-- 5. Opening a run to others needs Strava connected and an Instagram handle,
-- so the people who come know who is hosting. Private runs need neither.
create function public.run_host_identity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.visibility <> 'open' or (tg_op = 'UPDATE' and old.visibility = 'open') then return new; end if;
  if not exists (select 1 from strava_connections s where s.user_id = new.host_id and not s.revoked)
     or not exists (select 1 from profiles p where p.user_id = new.host_id and p.instagram is not null) then
    raise exception 'host_needs_strava_instagram' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.run_host_identity() from public, anon, authenticated;
create trigger run_host_identity before insert or update of visibility on public.runs
  for each row execute function public.run_host_identity();
