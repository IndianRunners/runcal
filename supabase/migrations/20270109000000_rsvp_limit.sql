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
