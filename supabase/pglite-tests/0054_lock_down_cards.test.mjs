// Run from the repo root:  npm i --no-save @electric-sql/pglite && node supabase/pglite-tests/0054_lock_down_cards.test.mjs
// Runs VoidCard's own card migrations in PGlite (Postgres in WASM) with a minimal Supabase stand-in, shows
// what the public key can read before 0054_vcard_lock_down_cards.sql, then applies it and checks again.
import { readFileSync, readdirSync } from "node:fs";
const from = process.env.PGLITE ?? "@electric-sql/pglite";
const { PGlite } = await import(from);
const contrib = async (name) => (await import(process.env.PGLITE ? new URL(`contrib/${name}.js`, from).href : `${from}/contrib/${name}`))[name];
const extensions = { citext: await contrib("citext"), pg_trgm: await contrib("pg_trgm"), pgcrypto: await contrib("pgcrypto") };

const migration = (name) => readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), "utf8");
// Everything before 0054, in order, except what needs parts only hosted Supabase has: the demo card's
// seed (0024), storage (0028) and pg_cron (0031). None of them touch the card tables' rules.
const SKIP = ["0024", "0028", "0031"];
const EARLIER = readdirSync(new URL("../migrations/", import.meta.url))
  .filter((file) => file.endsWith(".sql") && file < "0054" && !SKIP.includes(file.slice(0, 4)))
  .sort()
  .map((file) => file.slice(0, -4));

// citext goes first: 0001 uses the type a few lines before it creates the extension.
const STUB = String.raw`create extension citext;
create role anon nologin noinherit;
create role authenticated nologin noinherit;
create role service_role nologin noinherit bypassrls;

create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid
language sql stable
as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;

grant usage on schema public to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;

create table public.profiles (id uuid primary key references auth.users(id), role text not null default 'user');
`;

const OWNER = "aaaaaaaa-0000-4000-8000-000000000001";
const STRANGER = "bbbbbbbb-0000-4000-8000-000000000002";

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
  if (!ok) failures++;
};

async function as(db, role, sub, sql) {
  try {
    return await db.transaction(async (tx) => {
      await tx.exec(`set local role ${role}`);
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [sub ?? ""]);
      const r = await tx.query(sql);
      return { rows: r.rows, affected: r.affectedRows ?? 0, error: null };
    });
  } catch (e) {
    return { rows: [], affected: 0, error: e.message };
  }
}

async function voidcard() {
  const db = new PGlite({ extensions });
  await db.exec(STUB);
  await db.exec(`insert into auth.users (id) values ('${OWNER}'), ('${STRANGER}');
    insert into public.profiles (id) values ('${OWNER}'), ('${STRANGER}');`);
  for (const name of EARLIER) {
    try { await db.exec(migration(name)); } catch (e) { throw new Error(`${name}: ${e.message}`); }
  }
  await db.exec(`
    insert into public.vcard_profile_ext (user_id, username, bio, sections, sections_draft, published, password_hash)
      values ('${OWNER}', 'locked', 'private bio', '[{"secret":"section"}]', '[{"secret":"draft"}]', true, 'hash');
    insert into public.vcard_profiles (owner_user_id, username, sections, sections_draft, published, password_hash)
      values ('${OWNER}', 'locked-too', '[{"secret":"section"}]', '[{"secret":"draft"}]', true, 'hash');
    insert into public.vcard_ab_variants (user_id, name, sections, enabled)
      values ('${OWNER}', 'B', '[{"secret":"section"}]', true);
    insert into public.vcard_custom_domains (user_id, hostname, status, txt_token) values ('${OWNER}', 'locked.example.com', 'active', 'token');
  `);
  return db;
}

const TABLES = { vcard_profile_ext: "user_id", vcard_profiles: "owner_user_id", vcard_ab_variants: "user_id" };
const SEARCH = `select password_hash, sections_draft from public.vcard_search_profiles('locked')`;

// ---------- 1. The leak, before the migration ----------
const db = await voidcard();
for (const table of Object.keys(TABLES)) {
  const seen = await as(db, "anon", null, `select * from public.${table}`);
  check(`before: anyone can read ${table}`, seen.rows.length === 1, seen.error ?? "");
}
{
  const seen = await as(db, "anon", null, `select password_hash, sections, sections_draft from public.vcard_profile_ext`);
  check("before: ...password hash, sections and draft included", seen.rows[0]?.password_hash === "hash" && seen.rows[0]?.sections_draft[0]?.secret === "draft");
  const found = await as(db, "authenticated", STRANGER, SEARCH);
  check("before: anyone signed in can read them through the search function", found.rows[0]?.password_hash === "hash", found.error ?? "");
}

// ---------- 2. After it ----------
const lockDown = migration("0054_vcard_lock_down_cards");
await db.exec(lockDown);
for (const [table, owner] of Object.entries(TABLES)) {
  for (const [who, role, sub] of [["a visitor", "anon", null], ["another signed-in person", "authenticated", STRANGER]]) {
    const seen = await as(db, role, sub, `select * from public.${table}`);
    check(`${who} reads nothing from ${table}`, !seen.error && seen.rows.length === 0, seen.error ?? "");
  }
  const own = await as(db, "authenticated", OWNER, `select * from public.${table}`);
  check(`the owner still reads their own ${table}`, own.rows.length === 1, own.error ?? "");
  const change = await as(db, "authenticated", OWNER, `update public.${table} set sections = '[]' where ${owner} = '${OWNER}'`);
  check(`the owner still changes their own ${table}`, change.affected === 1, change.error ?? "");
  const server = await as(db, "service_role", null, `select * from public.${table}`);
  check(`the server still reads ${table}`, server.rows.length === 1, server.error ?? "");
}
for (const [who, role, sub] of [["a visitor", "anon", null], ["another signed-in person", "authenticated", STRANGER]]) {
  const found = await as(db, role, sub, SEARCH);
  check(`${who} can't use the search function`, /permission denied/.test(found.error ?? ""), found.error ?? "");
}
{
  const found = await as(db, "service_role", null, SEARCH);
  check("the server can still use the search function", found.rows.length === 1, found.error ?? "");
  const domain = await as(db, "anon", null, `select username::text from public.vcard_active_domains where hostname = 'locked.example.com'`);
  check("a custom domain still finds its card", domain.rows[0]?.username === "locked", domain.error ?? "");
}

// ---------- 3. Safe to run again, or where a table was never created ----------
{
  let error = null;
  try { await db.exec(lockDown); } catch (e) { error = e.message; }
  check("it can run twice", !error, error ?? "");
  const empty = new PGlite({ extensions });
  await empty.exec(STUB);
  try { await empty.exec(lockDown); } catch (e) { error = e.message; }
  check("it runs where the card tables don't exist", !error, error ?? "");
}
{
  // The check at the end of the migration refuses a public rule under any other name.
  const other = await voidcard();
  await other.exec(`create policy leftover on public.vcard_profiles for select to public using (published)`);
  let error = null;
  try { await other.exec(lockDown); } catch (e) { error = e.message; }
  check("it stops if another rule still opens a card table", /leftover/.test(error ?? ""), error ?? "no error");

  await other.exec("rollback");
  await other.exec(`drop policy leftover on public.vcard_profiles; alter table public.vcard_profiles disable row level security`);
  error = null;
  try { await other.exec(lockDown); } catch (e) { error = e.message; }
  check("it stops if the rules are switched off on a card table", /security is off on: vcard_profiles/.test(error ?? ""), error ?? "no error");
}

console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
