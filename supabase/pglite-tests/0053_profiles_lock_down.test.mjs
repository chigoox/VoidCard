// Run from the repo root:  npm i --no-save @electric-sql/pglite && node supabase/pglite-tests/0053_profiles_lock_down.test.mjs
// Loads supabase/migrations/0053_ed5_profiles_lock_down.sql into PGlite (Postgres in WASM) with a minimal Supabase stand-in
// (anon, authenticated and service_role, auth.uid(), Supabase's default grants) and checks it.
// Tests VoidCard migration 0053 (ED5 shared profiles lock-down) on PGlite against a copy of the LIVE
// public.profiles (2026-12-08): 16 columns, both policies "to public", RLS on but not forced, every
// table privilege granted to anon, authenticated and service_role, a postgres-owned security-definer
// writer like handle_new_user, and the security-invoker ed5tcg_user_creation_summary view.
import { readFileSync } from "node:fs";
const { PGlite } = await import(process.env.PGLITE ?? "@electric-sql/pglite");

const STUB = String.raw`create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid
language sql stable
as $$
  select nullif(
    coalesce(
      current_setting('request.jwt.claim.sub', true),
      nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
    ),
    ''
  )::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`;
const MIGRATION = new URL("../../supabase/migrations/0053_ed5_profiles_lock_down.sql", import.meta.url);

const ME = "aaaaaaaa-0000-4000-8000-000000000001";
const OTHER = "bbbbbbbb-0000-4000-8000-000000000002";

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
};

async function as(db, role, sub, sql, params = []) {
  try {
    return await db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}`);
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub ?? ""]);
      const r = await tx.query(sql, params);
      return { rows: r.rows, affected: r.affectedRows ?? 0, error: null, code: null };
    });
  } catch (e) {
    return { rows: [], affected: 0, error: e.message, code: e.code ?? null };
  }
}
const read = async (db, id, col) => (await db.query(`select ${col}::text v from public.profiles where id = $1`, [id])).rows[0]?.v;

async function liveDb() {
  const db = new PGlite();
  await db.exec(STUB);
  await db.exec(`
    insert into auth.users (id, email) values ('${ME}', 'me@example.test'), ('${OTHER}', 'other@example.test');
    create table public.profiles (
      id uuid primary key references auth.users(id),
      email text, username text, display_name text,
      role text not null default 'user',
      created_at timestamptz not null default timezone('utc', now()),
      origin_site text, avatar_url text,
      gold integer default 0, shards integer default 0, xp integer default 0, level integer default 1,
      total_gold_earned integer default 0, is_banned boolean default false,
      updated_at timestamptz default timezone('utc', now()),
      is_admin boolean default false
    );
    alter table public.profiles enable row level security;
    create policy "Users update own profile" on public.profiles for update using (auth.uid() = id) with check (auth.uid() = id);
    create policy "Users view own profile" on public.profiles for select using (auth.uid() = id);
    -- handle_new_user's grant: 100 gold, 10 shards
    insert into public.profiles (id, email, username, gold, shards) values
      ('${ME}', 'me@example.test', 'me', 100, 10), ('${OTHER}', 'other@example.test', 'other', 100, 10);

    -- like handle_new_user: postgres-owned, security definer
    create function public.test_definer_award(uid uuid) returns void language sql security definer set search_path = ''
      as $f$ update public.profiles set gold = gold + 5, xp = xp + 1 where id = uid $f$;
    -- an RPC that runs as the caller
    create function public.test_invoker_promote(uid uuid) returns void language sql security invoker set search_path = ''
      as $f$ update public.profiles set role = 'admin' where id = uid $f$;

    create view public.ed5tcg_user_creation_summary with (security_invoker = true) as
      select id, username, display_name, email from public.profiles;

    -- an admin-only table guarded the way VoidCard 0025/0029 guard theirs
    create table public.vcard_settings (key text primary key, value text);
    alter table public.vcard_settings enable row level security;
    create policy "admins read settings" on public.vcard_settings for select to authenticated
      using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'));
    insert into public.vcard_settings values ('secret', 'only admins');
  `);
  return db;
}

// ---------- 1. The hole, before the migration ----------
{
  const db = await liveDb();
  const up = await as(db, "authenticated", ME, `update public.profiles set role = 'admin', gold = 999999 where id = $1`, [ME]);
  check("before: a user can make themselves admin and rich", !up.error && up.affected === 1, up.error ?? "");
  const s = await as(db, "authenticated", ME, `select * from public.vcard_settings`);
  check("before: ...and then read admin-only data", s.rows.length === 1);
  const cb = await as(db, "authenticated", ME, `insert into public.profiles (id, origin_site) values ($1, 'x') on conflict (id) do update set origin_site = excluded.origin_site`, [ME]);
  check("before: worldafter's callback upsert already fails", !!cb.error, cb.code ?? "");
  const del = await as(db, "authenticated", ME, `delete from public.profiles where id = $1`, [ME]);
  check("before: a user's delete is a silent no-op", !del.error && del.affected === 0);
}

// ---------- 2. After the migration ----------
const db = await liveDb();
const sql = readFileSync(MIGRATION, "utf8");
await db.exec(sql);
await db.exec(sql);
check("migration runs twice", true);
const trig = await db.query(`select count(*)::int n from pg_trigger where tgrelid = 'public.profiles'::regclass and not tgisinternal`);
check("exactly one trigger on profiles", trig.rows[0].n === 1);

// allowed columns
for (const [col, val] of [["username", "'me2'"], ["display_name", "'Me'"], ["avatar_url", "'https://x/a.png'"], ["updated_at", "now()"]]) {
  const r = await as(db, "authenticated", ME, `update public.profiles set ${col} = ${val} where id = $1`, [ME]);
  check(`user can change own ${col}`, !r.error && r.affected === 1, r.error ?? "");
}

// protected columns
const PROTECTED = [["role", "'admin'"], ["role", "'superadmin'"], ["is_admin", "true"], ["gold", "999999"], ["shards", "999"],
  ["xp", "999"], ["level", "99"], ["total_gold_earned", "999"], ["is_banned", "true"], ["email", "'x@evil.test'"],
  ["origin_site", "'evil'"], ["created_at", "now() - interval '9 years'"], ["id", `'${OTHER}'`]];
for (const [col, val] of PROTECTED) {
  const before = await read(db, ME, col === "id" ? "username" : col);
  const r = await as(db, "authenticated", ME, `update public.profiles set ${col} = ${val} where id = $1`, [ME]);
  const after = await read(db, ME, col === "id" ? "username" : col);
  check(`user can't change own ${col} = ${val}`, !!r.error && r.code === "42501" && before === after, r.error ?? `affected ${r.affected}`);
}
{
  const r = await as(db, "authenticated", ME, `update public.profiles set role = 'admin', gold = 5 where id = $1`, [ME]);
  check("error names the columns, not the values", !!r.error && r.error.includes("gold, role") && !r.error.includes("admin") && !r.error.includes("5"), r.error ?? "");
  const mixed = await as(db, "authenticated", ME, `update public.profiles set username = 'sneaky', role = 'admin' where id = $1`, [ME]);
  check("a mixed update is refused whole", !!mixed.error && (await read(db, ME, "username")) === "me2");
}

// whole-row writers keep working
{
  const r = await as(db, "authenticated", ME, `update public.profiles set username = 'me3', role = role, gold = gold, is_admin = is_admin, email = email where id = $1`, [ME]);
  check("resending protected columns unchanged still works", !r.error && r.affected === 1, r.error ?? "");
  const cols = (await db.query(`select string_agg(column_name, ',' order by ordinal_position) c from information_schema.columns where table_schema='public' and table_name='profiles'`)).rows[0].c;
  const full = await as(db, "authenticated", ME,
    `update public.profiles p set (${cols}) = (select ${cols.split(",").map((c) => c === "display_name" ? "'Whole Row'" : `q.${c}`).join(",")} from public.profiles q where q.id = $1) where p.id = $1`, [ME]);
  check("writing the whole row back with one change works", !full.error && (await read(db, ME, "display_name")) === "Whole Row", full.error ?? "");
}

// other people's rows, anon
{
  const r = await as(db, "authenticated", ME, `update public.profiles set username = 'hijack' where id = $1`, [OTHER]);
  check("user can't change someone else's row", !r.error && r.affected === 0 && (await read(db, OTHER, "username")) === "other");
  const a = await as(db, "anon", null, `update public.profiles set role = 'admin' where id = $1`, [OTHER]);
  check("anon can't update anything", a.affected === 0 && (await read(db, OTHER, "role")) === "user", a.error ?? "");
}

// inserts, deletes, truncate
{
  await db.exec(`insert into auth.users (id) values ('cccccccc-0000-4000-8000-000000000003')`);
  const ins = await as(db, "authenticated", "cccccccc-0000-4000-8000-000000000003", `insert into public.profiles (id, role) values ($1, 'admin')`, ["cccccccc-0000-4000-8000-000000000003"]);
  check("user can't insert a profile", !!ins.error, ins.code ?? "");
  const ains = await as(db, "anon", null, `insert into public.profiles (id) values ('cccccccc-0000-4000-8000-000000000003')`);
  check("anon can't insert a profile", !!ains.error);
  const cb = await as(db, "authenticated", ME, `insert into public.profiles (id, origin_site) values ($1, 'x') on conflict (id) do update set origin_site = excluded.origin_site`, [ME]);
  check("worldafter's callback upsert fails as before", !!cb.error, cb.code ?? "");
  const del = await as(db, "authenticated", ME, `delete from public.profiles where id = $1`, [ME]);
  check("a user's delete is still a silent no-op", !del.error && del.affected === 0, del.error ?? "");
  for (const role of ["anon", "authenticated"]) {
    const t = await as(db, role, ME, `truncate public.profiles`);
    check(`${role} can't truncate profiles`, !!t.error);
  }
}

// reads unchanged
{
  const own = await as(db, "authenticated", ME, `select id, role, gold from public.profiles`);
  check("user still reads only their own row, role included", own.rows.length === 1 && own.rows[0].id === ME);
  const anon = await as(db, "anon", null, `select * from public.profiles`);
  check("anon reads return nothing, without an error", !anon.error && anon.rows.length === 0, anon.error ?? "");
  const view = await as(db, "authenticated", ME, `select * from public.ed5tcg_user_creation_summary`);
  check("the ed5tcg summary view still works", !view.error && view.rows.length === 1, view.error ?? "");
}

// trusted writers
{
  const sr = await as(db, "service_role", null, `update public.profiles set role = 'admin', is_banned = true, gold = 1 where id = $1`, [OTHER]);
  check("the service role can change role, ban and gold", !sr.error && sr.affected === 1, sr.error ?? "");
  await db.query(`update public.profiles set role = 'user', is_banned = false where id = $1`, [OTHER]);
  check("the SQL editor (postgres) can change role", (await read(db, OTHER, "role")) === "user");
  const goldBefore = Number(await read(db, ME, "gold"));
  const def = await as(db, "authenticated", ME, `select public.test_definer_award($1)`, [ME]);
  check("a postgres-owned security-definer function still writes gold for a user", !def.error && Number(await read(db, ME, "gold")) === goldBefore + 5, def.error ?? "");
  const inv = await as(db, "authenticated", ME, `select public.test_invoker_promote($1)`, [ME]);
  check("a security-invoker function can't promote the caller", !!inv.error && (await read(db, ME, "role")) === "user", inv.error ?? "");
}

// the escalation path end to end
{
  const up = await as(db, "authenticated", OTHER, `update public.profiles set role = 'admin' where id = $1`, [OTHER]);
  const s = await as(db, "authenticated", OTHER, `select * from public.vcard_settings`);
  check("a user can no longer promote themselves into admin-only data", !!up.error && s.rows.length === 0);
}

// guard holds even if someone grants everything back, and covers new columns
{
  await db.exec(`grant all on public.profiles to anon, authenticated;`);
  const up = await as(db, "authenticated", OTHER, `update public.profiles set role = 'superadmin' where id = $1`, [OTHER]);
  check("after a later 'grant all', role still can't be changed", !!up.error && (await read(db, OTHER, "role")) === "user", up.error ?? "");
  await db.exec(`alter table public.profiles add column coins integer default 0;`);
  const c = await as(db, "authenticated", OTHER, `update public.profiles set coins = 1000 where id = $1`, [OTHER]);
  check("a column added later is protected by default", !!c.error && (await read(db, OTHER, "coins")) === "0", c.error ?? "");
}

// the self-check refuses a broken state
{
  const db2 = await liveDb();
  await db2.exec(sql);
  await db2.exec(`alter table public.profiles disable trigger ed5_profiles_guard;`);
  const selfCheck = sql.slice(sql.indexOf("do $$"), sql.lastIndexOf("commit;"));
  let err = null;
  try { await db2.exec(selfCheck); } catch (e) { err = e.message; }
  check("the self-check fails when the guard is disabled", !!err && err.includes("missing or disabled"), err ?? "");
}

console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
