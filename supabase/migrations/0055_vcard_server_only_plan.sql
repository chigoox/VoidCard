-- 0055 vcard_server_only_plan: the plan, the verified badge, extra storage and the other columns the
-- server looks after on vcard_profile_ext are written by the server only.
--
-- The row rules don't change: signed-in owners still read their own card and save it with their own
-- access. This says which columns those saves may contain. The list is what the app sends today:
-- updateManagedProfile() in apps/web/lib/profiles.ts, and the notification and privacy settings.
--
-- A column added later is server-only until it is granted here. If an owner's save needs it, grant insert
-- and update on it to authenticated in the migration that adds it.
--
-- Works with the app as it is, before or after any deploy. Apply by hand in the Supabase SQL editor, all at
-- once. Safe to run twice.

begin;

do $$
declare
  open_columns text;
begin
  if to_regclass('public.vcard_profile_ext') is null then
    return;
  end if;

  -- Also clears any column permissions given before.
  revoke insert, update on table public.vcard_profile_ext from public, anon, authenticated;

  -- user_id is in both because an upsert sets every column it is sent. The row rule keeps it the owner's own.
  grant
    insert (
      user_id, username, display_name, bio, avatar_url, theme, custom_css, sections,
      sections_draft, published, password_hash, scheduled_publish_at, is_indexable, ai_indexing,
      weekly_digest_enabled
    ),
    update (
      user_id, username, display_name, bio, avatar_url, theme, custom_css, sections,
      sections_draft, published, password_hash, scheduled_publish_at, is_indexable, ai_indexing,
      weekly_digest_enabled
    )
    on table public.vcard_profile_ext to authenticated;

  -- Refuse to commit if any of these can still be written, for example through another role.
  select string_agg(who || '.' || col, ', ')
    into open_columns
    from unnest(array['anon', 'authenticated']) as who,
         unnest(array['plan', 'verified', 'bonus_storage_bytes', 'remove_branding', 'custom_font_url']) as col
   where has_column_privilege(who, 'public.vcard_profile_ext', col, 'INSERT')
      or has_column_privilege(who, 'public.vcard_profile_ext', col, 'UPDATE');
  if open_columns is not null then
    raise exception 'These can still be written without the server: %', open_columns;
  end if;
end;
$$;

commit;
