-- Already on the hosted project: a race can be listed before its date is announced.
-- date_status 'tba' rows carry a null race_date. Idempotent so it is a no-op there.
alter table public.races add column if not exists date_status text not null default 'confirmed';
alter table public.races alter column race_date drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'races_date_status_check') then
    alter table public.races add constraint races_date_status_check check (date_status in ('confirmed', 'tba'));
  end if;
end $$;
