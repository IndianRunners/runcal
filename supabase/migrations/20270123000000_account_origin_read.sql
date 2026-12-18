-- A runner's own account origin, readable by that runner only.
--
-- The account page needs to know whether a connect would be allowed before it
-- shows a button that would be refused. Origin is the only fact it needs, and
-- only ever its own row: service_role keeps full access, anon keeps none.
grant select on public.account_origin to authenticated;

drop policy if exists account_origin_own on public.account_origin;
create policy account_origin_own on public.account_origin
  for select to authenticated
  using (auth.uid() = user_id);
