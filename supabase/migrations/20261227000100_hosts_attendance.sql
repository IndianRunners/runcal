-- Who hosts a run, and who actually ran it.
--
-- hosted_by: the club or clubs behind a run ("Deccan Striders x Pune
-- Roadrunners"), written by the host. Shown on the run and in the runner's own
-- Strava activity.
-- attended: the host ticks who showed up. A runner's page counts only those.

alter table public.runs add column if not exists hosted_by text;
alter table public.runs drop constraint if exists runs_hosted_by_check;
alter table public.runs add constraint runs_hosted_by_check check (
  hosted_by is null or (char_length(btrim(hosted_by)) between 2 and 80
    and hosted_by !~* '(https?://|www\.|\.(com|in|net|org|xyz|io|ru)\y)')
);
grant insert (hosted_by) on public.runs to authenticated;
grant update (hosted_by) on public.runs to authenticated;

alter table public.run_joins add column if not exists attended boolean not null default false;
-- A runner cannot tick themselves: only the host writes this column.
grant update (attended) on public.run_joins to authenticated;
drop policy if exists "hosts mark who ran" on public.run_joins;
create policy "hosts mark who ran" on public.run_joins for update to authenticated
  using (public.run_is_host(run_id)) with check (public.run_is_host(run_id));

-- A join always starts unticked, whatever the insert carried.
create or replace function public.run_join_unticked() returns trigger
language plpgsql as $$
begin
  new.attended := false;
  return new;
end $$;
drop trigger if exists run_join_unticked on public.run_joins;
create trigger run_join_unticked before insert on public.run_joins
  for each row execute function public.run_join_unticked();

-- The host's list for ticking: first names only, as everywhere else.
create or replace function public.run_roster(p_run uuid)
returns table (user_id uuid, name text, role text, attended boolean)
language sql stable security definer set search_path = public as $$
  select j.user_id, coalesce(nullif(split_part(btrim(p.display_name), ' ', 1), ''), 'Runner'), j.role, j.attended
  from run_joins j
  left join profiles p on p.user_id = j.user_id
  where j.run_id = p_run and exists (select 1 from runs r where r.id = p_run and r.host_id = auth.uid())
  order by j.created_at
$$;
revoke all on function public.run_roster(uuid) from public, anon;
grant execute on function public.run_roster(uuid) to authenticated;

create or replace view public.open_runs as
  select r.id, r.title, public.run_next_at(r) as next_at, r.starts_at, r.duration_min,
         r.repeats_weekly, r.repeat_until, r.city, r.meeting_point, r.map_url,
         r.distance_km, r.pace_from_s, r.pace_to_s, r.capacity, r.joined, r.notes,
         r.kind, r.race_slug, r.volunteers, r.hosted_by
  from public.runs r
  where r.visibility = 'open' and not r.cancelled and public.run_next_at(r) is not null;

-- The runner page gains two real counts: group runs the host ticked them at,
-- and runs they hosted that have happened.
create or replace function public.runner_page(p_handle text)
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'handle', p.handle,
    'name', p.display_name,
    'city', p.city,
    'races', coalesce((
      select jsonb_agg(jsonb_build_object('slug', r.slug, 'date', e.date, 'distance', v.distance) order by e.date nulls last)
      from rsvps v
      join race_editions e on e.id = v.edition_id
      join races r on r.id = e.race_id
      where v.user_id = p.user_id
        and (e.date is null or e.date >= (now() at time zone 'Asia/Kolkata')::date)
    ), '[]'::jsonb),
    'runs', coalesce((
      select jsonb_agg(to_jsonb(o) order by o.next_at)
      from open_runs o join runs x on x.id = o.id
      where x.host_id = p.user_id
    ), '[]'::jsonb),
    'ran_together', (select count(*) from run_joins j where j.user_id = p.user_id and j.attended),
    'hosted', (select count(*) from runs x where x.host_id = p.user_id and x.visibility = 'open'
               and not x.cancelled and x.starts_at < now())
  )
  from profiles p
  where p.handle is not null and p.handle = lower(btrim(p_handle))
$$;
