-- 0054 vcard_lock_down_cards: only a card's owner and the server can read it straight from the database.
--
-- PUT THE CODE LIVE FIRST. Until the version of lib/discover.ts and lib/profiles.ts that came with this file
-- is live, Discover and the requests with no signed-in owner (API keys, webhooks, wallet passes, contact
-- exchange links) read these tables with the public key. Run this too early and they find no cards.
--
-- A card's password is checked by VoidCard's pages, but the tables behind them were open: each had a rule
-- that let anyone read every published row, all columns included. With the public key that every visitor's
-- browser is given, one request such as
--   GET /rest/v1/vcard_profiles?username=eq.<card>&select=*
-- returned a locked card's sections, its unpublished draft (sections_draft) and its password hash.
-- vcard_search_profiles() ignores those rules, so anyone signed in could read unpublished cards as well.
--
-- What this changes:
--   1. Drops the public read rules on vcard_profile_ext (main cards), vcard_profiles (extra cards) and
--      vcard_ab_variants (each A/B version is a full copy of a card's sections). The owner rules stay, so
--      signed-in owners still read and change their own cards.
--   2. Only the service role can run vcard_search_profiles(). Nothing in the app calls it today.
--   3. Stops, changing nothing, if any other rule still lets someone read these tables without a check
--      on who they are.
--   vcard_active_domains is unchanged: it shows a custom domain and its username, nothing else.
--
-- Afterwards, ask owners of locked cards to set a new password: the old hash could already have been copied.
--
-- Apply by hand in the Supabase SQL editor, all at once. Safe to run twice.

begin;

drop policy if exists vcard_profile_ext_public_read on public.vcard_profile_ext;
drop policy if exists vcard_profiles_public_read on public.vcard_profiles;
drop policy if exists vcard_ab_variants_public_read on public.vcard_ab_variants;

do $$
declare
  still_open text;
begin
  if to_regprocedure('public.vcard_search_profiles(text, integer)') is not null then
    revoke all on function public.vcard_search_profiles(text, integer) from public, anon, authenticated;
    grant execute on function public.vcard_search_profiles(text, integer) to service_role;
  end if;

  select string_agg(format('%s on %s', policyname, tablename), ', ' order by tablename, policyname)
    into still_open
    from pg_policies
   where schemaname = 'public'
     and tablename in ('vcard_profile_ext', 'vcard_profiles', 'vcard_ab_variants')
     and cmd in ('SELECT', 'ALL')
     and coalesce(qual, '') not like '%auth.uid()%';
  if still_open is not null then
    raise exception 'Nothing was changed. These rules still let anyone read cards: %', still_open;
  end if;

  select string_agg(c.relname, ', ' order by c.relname)
    into still_open
    from pg_class c
   where c.relnamespace = 'public'::regnamespace
     and c.relname in ('vcard_profile_ext', 'vcard_profiles', 'vcard_ab_variants')
     and not c.relrowsecurity;
  if still_open is not null then
    raise exception 'Nothing was changed. Row level security is off on: %', still_open;
  end if;
end $$;

commit;
