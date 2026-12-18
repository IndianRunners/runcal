-- The COROS button on the sign-in sheet is for a runner who has no account yet,
-- so the only person who needs to know the flag is a signed-out visitor, and
-- anon cannot read feature_flags. This answers that one question and nothing
-- else; the table stays closed.
create or replace function public.coros_signin_open()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select enabled from public.feature_flags where name = 'coros_signin'), false);
$$;

revoke all on function public.coros_signin_open() from public;
grant execute on function public.coros_signin_open() to anon, authenticated;
