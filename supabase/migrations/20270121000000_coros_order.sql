-- The order he set: COROS alone, or COROS then Strava. Never Strava then COROS.
--
-- Two pieces.
--
-- 1. Where an account came from. Every account that exists today came in through
--    Strava, so they are recorded as such. A COROS sign-in records 'coros'.
-- 2. One switch for the open question: whether an account created through Strava
--    may still connect COROS later. Off means the order is enforced as he said
--    it; on means a Strava runner can add COROS after the fact. It is off here so
--    that nothing the ten connected runners can do today is taken away before he
--    answers.
create table if not exists public.account_origin (
  user_id uuid primary key references auth.users(id) on delete cascade,
  origin text not null check (origin in ('strava', 'coros')),
  created_at timestamptz not null default now()
);
alter table public.account_origin enable row level security;
revoke all on public.account_origin from anon, authenticated;
grant select, insert, update, delete on public.account_origin to service_role;

insert into public.account_origin (user_id, origin)
select id, 'strava' from auth.users
on conflict (user_id) do nothing;

insert into public.feature_flags (name, enabled, note)
values ('coros_after_strava', false, 'Whether an account created through Strava may also connect COROS; off keeps his order strict')
on conflict (name) do nothing;
