-- 0053 boox_core: Boox moves from Firebase (Firestore + Storage) to this shared
-- ED5 Supabase project. Boox owners are the same auth.users as VoidCard
-- (Boox ownerID == auth.users.id), so one login works across both apps.
--
-- Each former Firestore collection becomes a document table:
--   id text primary key, data jsonb (the document), created_at, updated_at.
-- Boox's data helpers read/write `data` and filter on `data->>'field'`, which
-- keeps the app's document-shaped code intact while Postgres stores it.
--
-- Access mirrors boox's former firestore.rules: server routes use the service
-- role (bypasses RLS); these policies constrain direct browser access only.
-- Fresh start: no data is copied from Firebase.

create or replace function public.boox_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

do $$
declare
  t text;
begin
  foreach t in array array[
    'boox_owners', 'boox_services', 'boox_appointments', 'boox_reviews',
    'boox_temps', 'boox_failed_jobs', 'boox_slot_holds', 'boox_carts'
  ] loop
    execute format($f$
      create table if not exists public.%1$I (
        id text primary key default gen_random_uuid()::text,
        data jsonb not null default '{}'::jsonb,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      )$f$, t);
    execute format('alter table public.%I enable row level security', t);
    execute format('drop trigger if exists %1$s_updated_at on public.%1$I', t);
    execute format(
      'create trigger %1$s_updated_at before update on public.%1$I
         for each row execute function public.boox_set_updated_at()', t);
  end loop;
end $$;

-- Lookup indexes for the fields boox filters on.
create index if not exists boox_owners_username_idx on public.boox_owners ((data->>'userName'));
create index if not exists boox_services_owner_idx on public.boox_services ((data->>'owner'));
create index if not exists boox_appointments_owner_idx on public.boox_appointments ((data->>'ownerID'));
create index if not exists boox_appointments_date_idx on public.boox_appointments ((data->>'apointmentDate'));
create index if not exists boox_reviews_owner_idx on public.boox_reviews ((data->>'owner'));

-- Owners: public read (booking pages render site info); owner writes own row.
drop policy if exists boox_owners_read on public.boox_owners;
create policy boox_owners_read on public.boox_owners for select using (true);
drop policy if exists boox_owners_insert on public.boox_owners;
create policy boox_owners_insert on public.boox_owners for insert
  with check (auth.uid()::text = id);
drop policy if exists boox_owners_update on public.boox_owners;
create policy boox_owners_update on public.boox_owners for update
  using (auth.uid()::text = id) with check (auth.uid()::text = id);

-- Services: public read; the owning provider writes.
drop policy if exists boox_services_read on public.boox_services;
create policy boox_services_read on public.boox_services for select using (true);
drop policy if exists boox_services_insert on public.boox_services;
create policy boox_services_insert on public.boox_services for insert
  with check (data->>'owner' = auth.uid()::text);
drop policy if exists boox_services_update on public.boox_services;
create policy boox_services_update on public.boox_services for update
  using (data->>'owner' = auth.uid()::text) with check (data->>'owner' = auth.uid()::text);
drop policy if exists boox_services_delete on public.boox_services;
create policy boox_services_delete on public.boox_services for delete
  using (data->>'owner' = auth.uid()::text);

-- Appointments: owners read their own; all writes are server-only.
drop policy if exists boox_appointments_read on public.boox_appointments;
create policy boox_appointments_read on public.boox_appointments for select
  using (data->>'ownerID' = auth.uid()::text);

-- Reviews: public read once approved; writes server-only.
drop policy if exists boox_reviews_read on public.boox_reviews;
create policy boox_reviews_read on public.boox_reviews for select
  using ((data->>'approved')::boolean is true);

-- Carts: the browser may create; never read back client-side.
drop policy if exists boox_carts_insert on public.boox_carts;
create policy boox_carts_insert on public.boox_carts for insert with check (true);

-- boox_temps, boox_failed_jobs, boox_slot_holds: no policies = server-only.

-- Atomic slot hold for open checkouts (replaces a Firestore transaction).
-- Claims SlotHolds/{owner}_{date} unless another live checkout holds it.
create or replace function public.boox_claim_slot(
  p_id text, p_owner text, p_date text, p_appointment text, p_minutes int default 30
) returns boolean
language plpgsql security definer set search_path = public as $$
declare
  now_ms bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  expires_ms bigint := now_ms + greatest(p_minutes, 1)::bigint * 60000;
  claimed int;
begin
  insert into public.boox_slot_holds (id, data)
  values (p_id, jsonb_build_object(
    'ownerID', p_owner, 'apointmentDate', p_date,
    'apointmentID', p_appointment, 'expiresAtMs', expires_ms))
  on conflict (id) do update set data = excluded.data
  where coalesce((public.boox_slot_holds.data->>'expiresAtMs')::bigint, 0) <= now_ms
     or public.boox_slot_holds.data->>'apointmentID' = p_appointment;
  get diagnostics claimed = row_count;
  return claimed > 0;
end $$;
revoke all on function public.boox_claim_slot(text, text, text, text, int) from public, anon, authenticated;
grant execute on function public.boox_claim_slot(text, text, text, text, int) to service_role;

-- Live updates for the admin dashboard and calendar (RLS still applies).
do $$
declare t text;
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    foreach t in array array['boox_owners', 'boox_services', 'boox_appointments'] loop
      if not exists (
        select 1 from pg_publication_tables
        where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
      ) then
        execute format('alter publication supabase_realtime add table public.%I', t);
      end if;
    end loop;
  end if;
end $$;

-- Images (logos, profile pictures, service photos). Public read; a signed-in
-- user may write only under images/{their uid}/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('boox-media', 'boox-media', true, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml'])
on conflict (id) do nothing;

drop policy if exists boox_media_read on storage.objects;
create policy boox_media_read on storage.objects for select
  using (bucket_id = 'boox-media');
drop policy if exists boox_media_insert on storage.objects;
create policy boox_media_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'boox-media' and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists boox_media_update on storage.objects;
create policy boox_media_update on storage.objects for update to authenticated
  using (bucket_id = 'boox-media' and (storage.foldername(name))[2] = auth.uid()::text);
drop policy if exists boox_media_delete on storage.objects;
create policy boox_media_delete on storage.objects for delete to authenticated
  using (bucket_id = 'boox-media' and (storage.foldername(name))[2] = auth.uid()::text);
