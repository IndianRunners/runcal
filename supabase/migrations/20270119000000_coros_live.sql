-- COROS goes live.
--
-- The client registration below is RunCal's own OAuth client, registered with
-- COROS's dynamic registration endpoint at mcpus.coros.com/connect/register.
-- A client id is public by design: it travels in the authorise URL. This one is
-- a public client (token_endpoint_auth_method "none"), so COROS issued no
-- secret, and there is nothing here to keep out of the repo.
insert into public.coros_app (id, client_id, client_secret, redirect_uri)
values (
  true,
  '14773be8-7f83-4d18-a3c3-761c2b3c62f5',
  null,
  'https://otsgsyrloyewwnbnnnzm.supabase.co/functions/v1/coros?action=callback'
)
on conflict (id) do update
  set client_id = excluded.client_id,
      client_secret = null,
      redirect_uri = excluded.redirect_uri;

-- He said to take it live, so the button shows.
update public.feature_flags
   set enabled = true,
       note = 'COROS connect is on: a runner can authorise their own COROS account',
       updated_at = now()
 where name = 'coros';
