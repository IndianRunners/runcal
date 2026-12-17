-- At most 30 upcoming races per runner. Real runners go to a handful; this stops
-- one account from saying "going" everywhere to read every going list.
create function public.rsvps_limit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return new; end if; -- admin and seed
  perform pg_advisory_xact_lock(hashtext('rsvps_limit:' || new.user_id::text)); -- no race between two taps
  if (select count(*) from rsvps r join race_editions e on e.id = r.edition_id
      where r.user_id = new.user_id and r.edition_id <> new.edition_id
        and (e.date is null or e.date >= (now() at time zone 'Asia/Kolkata')::date)) >= 30 then
    raise exception 'too_many_rsvps' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.rsvps_limit() from public, anon, authenticated;
create trigger rsvps_limit before insert on public.rsvps
  for each row execute function public.rsvps_limit();

-- A host keeps the Instagram that opened their run: it cannot be cleared while
-- they host an open run still to come. Deleting the account still works.
create function public.host_keeps_instagram() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null or new.instagram is not null or old.instagram is null then return new; end if;
  if exists (select 1 from runs r where r.host_id = new.user_id and r.visibility = 'open' and not r.cancelled
      and (r.starts_at > now() or (r.repeats_weekly and (r.repeat_until is null or r.repeat_until >= (now() at time zone 'Asia/Kolkata')::date)))) then
    raise exception 'host_keeps_instagram' using errcode = 'check_violation';
  end if;
  return new;
end $$;
revoke all on function public.host_keeps_instagram() from public, anon, authenticated;
create trigger host_keeps_instagram before update of instagram on public.profiles
  for each row execute function public.host_keeps_instagram();
