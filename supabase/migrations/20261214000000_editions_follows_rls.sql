-- Upgrade the baseline to the race / edition model.
--
--   races            one row per race, stable across years
--   race_editions    one row per year: date, distances, price, registration window, results
--   profiles         keyed by user_id, visibility public | private
--   rsvps            user, edition, distance
--   follows          user, race: the deadline reminder subscription
--   edition_city_counts   cached aggregate of rsvps by city, kept by triggers
--   submissions      organiser submissions and claims, reviewed by an admin
--
-- Privacy changes from the baseline:
--   * profiles were readable by anyone. Now: only public profiles, plus your own.
--   * rsvps were readable by anyone. Now: only your own. Everyone else sees counts.
--   * race_people listed names of everyone going. Dropped.

begin;

-- 0. Things that depend on columns we are about to change.
drop view if exists public.race_people;
drop materialized view if exists public.race_city_counts;

-- Helper: admins. Seeded by hand in the dashboard (insert into admins(user_id) ...).
create table public.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.admins enable row level security;
-- No policies: nobody reads or writes this through the API.

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.admins where user_id = auth.uid());
$$;

-- 1. races --------------------------------------------------------------------
alter table public.races
  add column id uuid not null default gen_random_uuid(),
  add column state text,
  add column organiser text,
  add column official_url text,
  -- Organiser's results page covering past years, when the per-edition link is unknown.
  add column results_archive_url text,
  add column claimed_by uuid references auth.users(id) on delete set null,
  add column updated_at timestamptz not null default now();
alter table public.races add constraint races_id_key unique (id);
alter table public.races add constraint races_slug_format
  check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$');

-- 2. race_editions --------------------------------------------------------------
create table public.race_editions (
  id uuid primary key default gen_random_uuid(),
  race_id uuid not null references public.races(id) on delete cascade,
  -- null while the organiser has not announced it (date_status = 'tba').
  date date,
  date_status text not null default 'confirmed' check (date_status in ('confirmed', 'tba')),
  distances text[] not null default '{}',
  -- Entry price in INR keyed by distance label, e.g. {"42.2K": 2350}. Only real numbers.
  entry_price jsonb not null default '{}'::jsonb,
  -- Cut-off and start time per distance, e.g. {"42.2K": "6h"}, {"42.2K": "05:15"}.
  cutoffs jsonb not null default '{}'::jsonb,
  start_times jsonb not null default '{}'::jsonb,
  venue text,
  registration_opens date,
  registration_closes date,
  -- Organiser's own wording, e.g. "or earlier when places are filled".
  registration_note text,
  results_url text,
  -- scheduled: organiser has announced the date
  -- provisional: date comes from a secondary listing, not the organiser
  -- completed: the race has been run
  -- cancelled
  status text not null default 'scheduled'
    check (status in ('scheduled', 'provisional', 'completed', 'cancelled')),
  -- Where the date and details were read. Shown on the race page.
  source_url text,
  source_label text,
  verified_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (race_id, date),
  check ((date_status = 'tba') = (date is null)),
  check (registration_closes is null or registration_opens is null
         or registration_closes >= registration_opens)
);
create index race_editions_date_idx on public.race_editions (date asc nulls last);
-- At most one undated edition per race.
create unique index race_editions_one_tba on public.race_editions (race_id) where date is null;
create index race_editions_closes_idx on public.race_editions (registration_closes)
  where registration_closes is not null;

-- Move the baseline's per-race date into an edition, then drop it from races.
-- A 'tba' race becomes an undated edition, so it stays on the calendar.
insert into public.race_editions (race_id, date, date_status, distances, source_url)
select id, case when date_status = 'tba' then null else race_date end,
       case when date_status = 'tba' or race_date is null then 'tba' else 'confirmed' end,
       distances, source_url
from public.races;

alter table public.races
  drop column race_date,
  drop column date_status,
  drop column distances,
  drop column source_url;

alter table public.race_editions enable row level security;
create policy race_editions_read on public.race_editions for select using (true);
create policy race_editions_admin_write on public.race_editions for all
  using (public.is_admin()) with check (public.is_admin());

-- races: anyone reads, admins write. A claimed race's organiser edits through submissions.
create policy races_admin_write on public.races for all
  using (public.is_admin()) with check (public.is_admin());

-- 3. profiles ------------------------------------------------------------------
alter table public.profiles rename column id to user_id;
alter table public.profiles
  add column visibility text not null default 'private'
    check (visibility in ('public', 'private'));

drop policy profiles_read on public.profiles;
drop policy profiles_insert_own on public.profiles;
drop policy profiles_update_own on public.profiles;

create policy profiles_read_public_or_own on public.profiles for select
  using (visibility = 'public' or user_id = auth.uid());
create policy profiles_insert_own on public.profiles for insert
  with check (user_id = auth.uid());
create policy profiles_update_own on public.profiles for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy profiles_delete_own on public.profiles for delete
  using (user_id = auth.uid());

-- 4. rsvps ---------------------------------------------------------------------
alter table public.rsvps
  add column edition_id uuid references public.race_editions(id) on delete cascade,
  add column distance text;

update public.rsvps r
set edition_id = e.id
from public.races ra
join public.race_editions e on e.race_id = ra.id
where ra.slug = r.race_slug;

alter table public.rsvps alter column edition_id set not null;
alter table public.rsvps drop constraint rsvps_race_slug_user_id_key;
drop index if exists public.rsvps_race_slug_idx;
alter table public.rsvps drop column race_slug;
alter table public.rsvps add constraint rsvps_user_edition_key unique (user_id, edition_id);
create index rsvps_edition_idx on public.rsvps (edition_id);

-- distance must be one the edition actually offers (or null: "not decided").
create or replace function public.rsvps_check_distance()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.distance is not null and not exists (
    select 1 from public.race_editions e
    where e.id = new.edition_id and new.distance = any (e.distances)
  ) then
    raise exception 'distance % is not offered at this edition', new.distance;
  end if;
  return new;
end $$;
create trigger rsvps_check_distance before insert or update on public.rsvps
  for each row execute function public.rsvps_check_distance();

drop policy rsvps_read on public.rsvps;
drop policy rsvps_insert_own on public.rsvps;
drop policy rsvps_delete_own on public.rsvps;

-- Only your own rows. Everyone else sees edition_city_counts.
create policy rsvps_read_own on public.rsvps for select using (user_id = auth.uid());
create policy rsvps_insert_own on public.rsvps for insert with check (user_id = auth.uid());
create policy rsvps_update_own on public.rsvps for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy rsvps_delete_own on public.rsvps for delete using (user_id = auth.uid());

-- 5. Cached city counts ----------------------------------------------------------
-- One row per (edition, city). Kept exact by triggers on rsvps and profiles, so a
-- page load reads a handful of rows by primary key and never scans rsvps.
create table public.edition_city_counts (
  edition_id uuid not null references public.race_editions(id) on delete cascade,
  city text not null,
  going integer not null check (going >= 0),
  primary key (edition_id, city)
);
alter table public.edition_city_counts enable row level security;
create policy edition_city_counts_read on public.edition_city_counts for select using (true);

create or replace function public.bump_city_count(p_edition uuid, p_city text, p_delta int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_city is null then return; end if;
  insert into public.edition_city_counts as c (edition_id, city, going)
  values (p_edition, p_city, greatest(p_delta, 0))
  on conflict (edition_id, city) do update set going = greatest(c.going + p_delta, 0);
  delete from public.edition_city_counts
  where edition_id = p_edition and city = p_city and going = 0;
end $$;
revoke all on function public.bump_city_count(uuid, text, int) from public, anon, authenticated;

create or replace function public.rsvps_count_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_city text;
begin
  if tg_op = 'INSERT' then
    select city into v_city from public.profiles where user_id = new.user_id;
    perform public.bump_city_count(new.edition_id, v_city, 1);
  elsif tg_op = 'DELETE' then
    select city into v_city from public.profiles where user_id = old.user_id;
    perform public.bump_city_count(old.edition_id, v_city, -1);
  elsif tg_op = 'UPDATE' and new.edition_id <> old.edition_id then
    select city into v_city from public.profiles where user_id = new.user_id;
    perform public.bump_city_count(old.edition_id, v_city, -1);
    perform public.bump_city_count(new.edition_id, v_city, 1);
  end if;
  return null;
end $$;
create trigger rsvps_count after insert or update or delete on public.rsvps
  for each row execute function public.rsvps_count_trigger();

create or replace function public.profiles_city_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if new.city is distinct from old.city then
    for r in select edition_id from public.rsvps where user_id = new.user_id loop
      perform public.bump_city_count(r.edition_id, old.city, -1);
      perform public.bump_city_count(r.edition_id, new.city, 1);
    end loop;
  end if;
  return null;
end $$;
create trigger profiles_city after update of city on public.profiles
  for each row execute function public.profiles_city_trigger();

-- A profile delete cascades to rsvps; the rsvps trigger then cannot see the city
-- any more, so take the counts down first.
create or replace function public.profiles_delete_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
declare r record;
begin
  for r in select edition_id from public.rsvps where user_id = old.user_id loop
    perform public.bump_city_count(r.edition_id, old.city, -1);
  end loop;
  delete from public.rsvps where user_id = old.user_id;
  return old;
end $$;
create trigger profiles_delete before delete on public.profiles
  for each row execute function public.profiles_delete_trigger();

-- Backfill from whatever rsvps already exist.
insert into public.edition_city_counts (edition_id, city, going)
select r.edition_id, p.city, count(*)
from public.rsvps r join public.profiles p on p.user_id = r.user_id
group by 1, 2;

-- 6. follows ---------------------------------------------------------------------
create table public.follows (
  user_id uuid not null references auth.users(id) on delete cascade,
  race_id uuid not null references public.races(id) on delete cascade,
  -- Used by the one-click unsubscribe link in reminder emails.
  unsubscribe_token uuid not null default gen_random_uuid() unique,
  created_at timestamptz not null default now(),
  primary key (user_id, race_id)
);
create index follows_race_idx on public.follows (race_id);
alter table public.follows enable row level security;
create policy follows_read_own on public.follows for select using (user_id = auth.uid());
create policy follows_insert_own on public.follows for insert with check (user_id = auth.uid());
create policy follows_delete_own on public.follows for delete using (user_id = auth.uid());

-- Public follower count per race, cached the same way as city counts.
alter table public.races add column followers integer not null default 0;
create or replace function public.follows_count_trigger()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    update public.races set followers = followers + 1 where id = new.race_id;
  else
    update public.races set followers = greatest(followers - 1, 0) where id = old.race_id;
  end if;
  return null;
end $$;
create trigger follows_count after insert or delete on public.follows
  for each row execute function public.follows_count_trigger();

-- Reminder log: one row per (user, edition, kind) so nobody gets the same email twice.
create table public.deadline_notices (
  user_id uuid not null references auth.users(id) on delete cascade,
  edition_id uuid not null references public.race_editions(id) on delete cascade,
  kind text not null check (kind in ('opens', 'closes_7d', 'closes_3d', 'closes_1d')),
  sent_at timestamptz not null default now(),
  primary key (user_id, edition_id, kind)
);
alter table public.deadline_notices enable row level security;
-- No policies: written by the reminder function with the service role only.


-- 7. Organiser submissions and claims ---------------------------------------------
create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  submitted_by uuid not null default auth.uid() references auth.users(id) on delete cascade,
  kind text not null check (kind in ('new', 'claim', 'update')),
  race_id uuid references public.races(id) on delete cascade,
  -- new / update: {name, city, state, organiser, official_url, date, distances,
  --   entry_price, registration_opens, registration_closes, venue}
  -- claim: {role, contact_phone, proof_url}
  payload jsonb not null default '{}'::jsonb,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  check ((kind = 'new') = (race_id is null))
);
create index submissions_pending_idx on public.submissions (created_at) where status = 'pending';
alter table public.submissions enable row level security;
create policy submissions_insert_own on public.submissions for insert
  with check (submitted_by = auth.uid() and status = 'pending' and reviewed_at is null);
create policy submissions_read_own_or_admin on public.submissions for select
  using (submitted_by = auth.uid() or public.is_admin());
create policy submissions_admin_update on public.submissions for update
  using (public.is_admin()) with check (public.is_admin());

-- Approve a submission. Admin only. Applies it and records the review.
create or replace function public.approve_submission(p_id uuid, p_note text default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  s public.submissions;
  v_race uuid;
  v_slug text;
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
    update public.race_editions e set
      entry_price = coalesce(p->'entry_price', e.entry_price),
      registration_opens = coalesce((p->>'registration_opens')::date, e.registration_opens),
      registration_closes = coalesce((p->>'registration_closes')::date, e.registration_closes),
      results_url = coalesce(p->>'results_url', e.results_url),
      venue = coalesce(p->>'venue', e.venue),
      updated_at = now()
    where e.race_id = v_race and e.date = (p->>'date')::date;
  end if;

  update public.submissions set status = 'approved', review_note = p_note, reviewed_at = now()
  where id = p_id;
  return v_race;
end $$;
revoke all on function public.approve_submission(uuid, text) from public, anon;
grant execute on function public.approve_submission(uuid, text) to authenticated;

create or replace function public.reject_submission(p_id uuid, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.submissions set status = 'rejected', review_note = p_note, reviewed_at = now()
  where id = p_id and status = 'pending';
end $$;
revoke all on function public.reject_submission(uuid, text) from public, anon;
grant execute on function public.reject_submission(uuid, text) to authenticated;

-- 8. Public read model for the static build -----------------------------------------
-- The build reads this once; browsing never touches the database.
-- Runs as its owner (not security_invoker) on purpose: it reads races.claimed_by,
-- which anon cannot select, and turns it into a boolean. Every column it exposes
-- is public, and both base tables are readable by anyone anyway.
create or replace view public.calendar as
select
  r.id as race_id, r.slug, r.name, r.city, r.state, r.organiser, r.official_url,
  r.results_archive_url, (r.claimed_by is not null) as verified, r.followers,
  e.id as edition_id, e.date, e.date_status, e.distances, e.entry_price, e.cutoffs, e.start_times,
  e.venue, e.registration_opens, e.registration_closes, e.registration_note, e.results_url, e.status,
  e.source_url, e.source_label, e.verified_on
from public.races r
join public.race_editions e on e.race_id = r.id;
grant select on public.calendar to anon, authenticated;

-- claimed_by is a user id: keep it out of the public API. The view exposes `verified`.
revoke select on public.races from anon, authenticated;
grant select (id, slug, name, city, state, organiser, official_url, results_archive_url, followers, created_at, updated_at)
  on public.races to anon, authenticated;

-- 9. Explicit privileges ---------------------------------------------------------
-- Written out rather than relying on the platform's default grants. RLS still
-- decides which rows; these decide which operations reach RLS at all.
revoke all on public.rsvps from anon;
grant select, insert, update, delete on public.rsvps to authenticated;
grant select, insert, update, delete on public.profiles to authenticated;
grant select on public.profiles to anon;
grant select on public.race_editions to anon, authenticated;
grant insert, update, delete on public.race_editions, public.races to authenticated; -- admins, via RLS
grant select on public.edition_city_counts to anon, authenticated;
revoke insert, update, delete on public.edition_city_counts from anon, authenticated;
grant select, insert, delete on public.follows to authenticated;
revoke all on public.follows from anon;
grant select, insert, update on public.submissions to authenticated;
revoke all on public.submissions from anon;
revoke all on public.deadline_notices, public.admins from anon, authenticated;

commit;
