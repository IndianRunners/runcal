-- Baseline: the schema already applied to the hosted project before the rebuild.
-- Kept verbatim so migration history matches what is deployed. The next migration
-- upgrades it to the race / edition model and locks down row level security.

create table if not exists public.races (
  slug text primary key,
  name text not null,
  city text not null,
  race_date date not null,
  distances text[] not null default '{}',
  source_url text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 2 and 40),
  city text not null check (char_length(city) between 2 and 40),
  created_at timestamptz not null default now()
);

create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  race_slug text not null references public.races(slug) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (race_slug, user_id)
);
create index if not exists rsvps_race_slug_idx on public.rsvps (race_slug);
create index if not exists rsvps_user_id_idx on public.rsvps (user_id);

alter table public.races enable row level security;
alter table public.profiles enable row level security;
alter table public.rsvps enable row level security;

create policy races_read on public.races for select using (true);

create policy profiles_read on public.profiles for select using (true);
create policy profiles_insert_own on public.profiles for insert with check (auth.uid() = id);
create policy profiles_update_own on public.profiles for update using (auth.uid() = id);

create policy rsvps_read on public.rsvps for select using (true);
create policy rsvps_insert_own on public.rsvps for insert with check (auth.uid() = user_id);
create policy rsvps_delete_own on public.rsvps for delete using (auth.uid() = user_id);

create materialized view if not exists public.race_city_counts as
select r.race_slug, p.city, count(*)::int as going
from public.rsvps r
join public.profiles p on p.id = r.user_id
group by 1, 2;
create unique index if not exists race_city_counts_key on public.race_city_counts (race_slug, city);
grant select on public.race_city_counts to anon, authenticated;

create or replace view public.race_people with (security_invoker = true) as
select r.race_slug, p.display_name, p.city, r.created_at
from public.rsvps r
join public.profiles p on p.id = r.user_id;
grant select on public.race_people to anon, authenticated;

grant select on public.races to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant select on public.rsvps to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant insert, delete on public.rsvps to authenticated;
