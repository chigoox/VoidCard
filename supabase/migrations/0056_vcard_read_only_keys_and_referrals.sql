-- 0056 vcard_read_only_keys_and_referrals: API keys and referrals are written by the server only. Signed-in
-- owners keep reading their own.
--
-- The app already works this way: keys are made and revoked in apps/web/app/api/v1/keys/route.ts and referrals
-- are credited in the Stripe webhook, both with the service role. The account page only reads.
--
-- Works with the app as it is, before or after any deploy. Apply by hand in the Supabase SQL editor, all at
-- once. Safe to run twice.

begin;

do $$
declare
  still_open text;
begin
  if to_regclass('public.vcard_api_keys') is not null then
    revoke all on table public.vcard_api_keys from public, anon, authenticated;
    grant select on table public.vcard_api_keys to authenticated;
    drop policy if exists vcard_keys_owner_rw on public.vcard_api_keys;
    drop policy if exists vcard_keys_owner_read on public.vcard_api_keys;
    create policy vcard_keys_owner_read on public.vcard_api_keys
      for select to authenticated using ((select auth.uid()) = user_id);
  end if;

  if to_regclass('public.vcard_referrals') is not null then
    revoke all on table public.vcard_referrals from public, anon, authenticated;
    grant select on table public.vcard_referrals to authenticated;
    drop policy if exists vcard_referrals_owner_rw on public.vcard_referrals;
    drop policy if exists vcard_referrals_owner_read on public.vcard_referrals;
    create policy vcard_referrals_owner_read on public.vcard_referrals
      for select to authenticated using ((select auth.uid()) = referrer_id);
  end if;

  -- Refuse to commit if either can still be written, for example through another role.
  select string_agg(who || ' ' || act || ' ' || tab, ', ')
    into still_open
    from unnest(array['anon', 'authenticated']) as who,
         unnest(array['public.vcard_api_keys', 'public.vcard_referrals']) as tab,
         unnest(array['INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) as act
   where to_regclass(tab) is not null
     and has_table_privilege(who, to_regclass(tab), act);
  if still_open is not null then
    raise exception 'These can still be written without the server: %', still_open;
  end if;
end;
$$;

commit;
