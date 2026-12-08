-- 0053 ed5_profiles_lock_down: signed-in users can no longer change their own role, admin flag, ban or balances.
--
-- public.profiles is the one profile every ED5 app shares (VoidCard, worldafter, IconMaker, Kinetone,
-- Desklings, ED5 TCG, Storyling). Its "Users update own profile" policy let a signed-in user update
-- every column of their own row through the API with the public anon key, so a single request such as
--   PATCH /rest/v1/profiles?id=eq.<their id>   {"role": "admin"}
-- made them an admin. Checks that trust profiles.role or is_admin include VoidCard's admin policies
-- (0025, 0029), ed5tcg_is_admin() (and through it ed5tcg_batch_generate_keys), system_alerts,
-- desklings_online_is_superadmin() and worldafter's admin and studio routes. gold, shards, xp, level,
-- total_gold_earned and is_banned were just as open.
--
-- What this changes:
--   1. A BEFORE UPDATE trigger refuses any change made as anon or authenticated (the API's roles) to a
--      column other than username, display_name, avatar_url and updated_at. An update that resends a
--      protected column with its current value still goes through, so an app that writes the whole row
--      back keeps working. A column added later is protected until it is added to the list below.
--      The service role, the SQL editor and security-definer functions owned by postgres (such as
--      handle_new_user) are not affected.
--   2. anon and authenticated lose INSERT, TRUNCATE, REFERENCES and TRIGGER on profiles. There is no
--      insert policy, so inserts already failed; rows come from handle_new_user and the service role.
--      SELECT, UPDATE and DELETE stay granted: RLS already limits them to the user's own row (and there
--      is no delete policy), and revoking them would turn today's silent no-ops into errors.
--   The two policies are unchanged.
--
-- Who writes profiles today (checked 2026-12-08):
--   - With the user's own session, only username and display_name (VoidCard lib/profiles.ts,
--     worldafter /api/account/profile). Both keep working.
--   - Everything else uses the service role: VoidCard's and worldafter's admin role changes, signups,
--     the forum's profile upsert. Not affected.
--   - On all 200 rows gold and shards hold only the signup grant from handle_new_user (100 and 10, or
--     0 and 0), and xp, level, total_gold_earned and is_banned have never changed, so no app writes them
--     from the browser.
--   - worldafter's auth/callback upserts origin_site with the user's session. That already fails (no
--     insert policy) and only logs a warning; it fails the same way after this.
--
-- Apply by hand in the Supabase SQL editor, all at once. Safe to run twice.

begin;

create or replace function public.ed5_profiles_guard()
returns trigger
language plpgsql
-- Must stay security invoker: the check reads current_user, which a security-definer function would
-- replace with its owner.
security invoker
set search_path = ''
as $$
declare
  editable constant text[] := array['username', 'display_name', 'avatar_url', 'updated_at'];
  changed text;
begin
  if current_user not in ('anon', 'authenticated') then
    return new;
  end if;

  select string_agg(n.key, ', ' order by n.key)
    into changed
    from jsonb_each(to_jsonb(new)) as n
   where n.key <> all (editable)
     and n.value is distinct from (to_jsonb(old) -> n.key);

  if changed is not null then
    -- Column names only, never values.
    raise exception 'Only the server can change these profile fields: %', changed
      using errcode = '42501';
  end if;

  return new;
end;
$$;

revoke all on function public.ed5_profiles_guard() from public, anon, authenticated;

drop trigger if exists ed5_profiles_guard on public.profiles;
create trigger ed5_profiles_guard
  before update on public.profiles
  for each row execute function public.ed5_profiles_guard();

revoke insert, truncate, references, trigger on table public.profiles from anon, authenticated;

-- Refuse to commit unless the guard is in place and the API roles can't insert or truncate.
do $$
begin
  if not exists (
    select 1 from pg_trigger
     where tgrelid = 'public.profiles'::regclass
       and tgname = 'ed5_profiles_guard'
       and tgenabled in ('O', 'A')
  ) then
    raise exception 'ed5_profiles_guard is missing or disabled on public.profiles';
  end if;

  if (select prosecdef from pg_proc where oid = 'public.ed5_profiles_guard()'::regprocedure) then
    raise exception 'ed5_profiles_guard must be security invoker';
  end if;

  if has_table_privilege('anon', 'public.profiles', 'INSERT')
     or has_table_privilege('authenticated', 'public.profiles', 'INSERT')
     or has_any_column_privilege('anon', 'public.profiles', 'INSERT')
     or has_any_column_privilege('authenticated', 'public.profiles', 'INSERT')
     or has_table_privilege('anon', 'public.profiles', 'TRUNCATE')
     or has_table_privilege('authenticated', 'public.profiles', 'TRUNCATE') then
    raise exception 'anon or authenticated can still insert into or truncate public.profiles';
  end if;
end $$;

commit;
