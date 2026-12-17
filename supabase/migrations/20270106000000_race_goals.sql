-- Race goals pick a distance and a target: "hm:120" is a sub-2 half,
-- "10k:fun" a 10K just for fun, "tri:fun" a triathlon to finish.
create or replace function public.strava_prefs_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(p) e
     where case
       when e.key = 'quote_kind' then e.value not in ('"any"'::jsonb, '"grit"'::jsonb, '"calm"'::jsonb)
       when e.key = 'race_goal' then jsonb_typeof(e.value) <> 'string'
         or (e.value #>> '{}') !~ '^((5k|10k|hm|m):(fun|[1-9][0-9]{1,2})|(tri|du):fun)$'
       when e.key = 'plan_weeks' then e.value not in ('12'::jsonb, '16'::jsonb, '20'::jsonb, '24'::jsonb)
       when e.key in ('run', 'ride', 'walk', 'swim', 'quotes', 'countdown', 'moment_names', 'goal_line',
                      'smart_names', 'multisport', 'gear') then jsonb_typeof(e.value) <> 'boolean'
       else true end)
$$;

-- The four goals that existed before, in the new form.
update public.strava_connections
   set prefs = jsonb_set(prefs, '{race_goal}', to_jsonb(case prefs ->> 'race_goal'
     when '5k25' then '5k:25' when '10k50' then '10k:50' when 'hm2' then 'hm:120' else 'm:240' end))
 where prefs ->> 'race_goal' in ('5k25', '10k50', 'hm2', 'm4');
