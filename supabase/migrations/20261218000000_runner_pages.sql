-- Runner pages: a public link (runcal.link/@handle) showing the races a
-- runner is going to and the open runs they host, so friends can join.
--
-- Nothing is public until the runner picks a handle. Clearing the handle
-- takes the page down. Private runs and follows are never on it.

alter table public.profiles
  add column if not exists handle text
    check (handle is null or (handle ~ '^[a-z0-9_]{3,20}$'
      and handle not in ('admin', 'runcal', 'support', 'help', 'api', 'www', 'runner', 'runs', 'race', 'account')));
create unique index if not exists profiles_handle on public.profiles (handle) where handle is not null;

-- One call for the whole page. Returns null when nobody has that handle.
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
    ), '[]'::jsonb)
  )
  from profiles p
  where p.handle is not null and p.handle = lower(btrim(p_handle))
$$;
revoke all on function public.runner_page(text) from public;
grant execute on function public.runner_page(text) to anon, authenticated;
