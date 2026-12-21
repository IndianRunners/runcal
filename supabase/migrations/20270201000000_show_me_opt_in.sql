-- "Show me to others going" is opt-in: nobody is listed to other runners going
-- to the same race or run until they tick it. Everyone starts unticked again,
-- since a default of on cannot be told apart from a choice.
alter table public.profiles alter column show_me set default false;
update public.profiles set show_me = false where show_me;

-- Same rule for a joiner with no profile row: hidden, not shown.
create or replace function public.run_people(p_run uuid)
 returns table(name text, is_host boolean, role text, instagram text, strava_id bigint)
 language sql
 stable security definer
 set search_path to 'public'
as $function$
  with r as (select * from runs where id = p_run),
  allowed as (
    select 1 from r where r.host_id = auth.uid()
      or exists (select 1 from run_joins j where j.run_id = p_run and j.user_id = auth.uid())
  )
  select coalesce(nullif(btrim(p.display_name), ''), 'Runner'), u.is_host, u.role, p.instagram,
    (select s.athlete_id from strava_connections s where s.user_id = u.user_id and not s.revoked)
  from (
    select r.host_id as user_id, true as is_host, 'runner'::text as role, null::timestamptz as at from r
    union all
    select j.user_id, false, j.role, j.created_at from run_joins j where j.run_id = p_run
  ) u
  left join profiles p on p.user_id = u.user_id
  where exists (select 1 from allowed)
    and (u.is_host or coalesce(p.show_me, false) or u.user_id = auth.uid())
  order by u.is_host desc, u.at
$function$;
