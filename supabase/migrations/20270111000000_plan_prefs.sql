-- Training plans keep three settings: on or off, the days the runner runs (1 = Monday)
-- and the long-run day. Without them here every save of a plan was refused.
create or replace function public.strava_prefs_ok(p jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(p) = 'object' and not exists (
    select 1 from jsonb_each(p) e
     where case
       when e.key = 'quote_kind' then e.value not in ('"any"'::jsonb, '"grit"'::jsonb, '"calm"'::jsonb)
       when e.key = 'race_goal' then jsonb_typeof(e.value) <> 'string'
         or (e.value #>> '{}') !~ '^((5k|10k|hm|m):(fun|[1-9][0-9]{1,2})|(tri|du):fun)$'
       when e.key = 'plan_days' then jsonb_typeof(e.value) <> 'array' or jsonb_array_length(e.value) > 7
         or exists (select 1 from jsonb_array_elements(e.value) d where d.value not in ('1','2','3','4','5','6','7'))
       when e.key = 'plan_long' then e.value not in ('1','2','3','4','5','6','7')
       when e.key = 'plan_weeks' then e.value not in ('12'::jsonb, '16'::jsonb, '20'::jsonb, '24'::jsonb)
       when e.key in ('run', 'ride', 'walk', 'swim', 'quotes', 'countdown', 'moment_names', 'goal_line',
                      'smart_names', 'multisport', 'gear', 'weather', 'aqi', 'plans') then jsonb_typeof(e.value) <> 'boolean'
       else true end)
$$;
