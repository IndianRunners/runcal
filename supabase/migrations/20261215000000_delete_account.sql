-- "Delete account" on the account page. Removes the auth user; every row the
-- runner owns (profile, rsvps, follows, submissions, notices) cascades, and the
-- count triggers take their city counts down first.
create or replace function public.delete_my_account()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  delete from public.profiles where user_id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
