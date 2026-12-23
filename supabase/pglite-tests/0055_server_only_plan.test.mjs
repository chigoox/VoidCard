// Run from the repo root:  npm i --no-save @electric-sql/pglite && node supabase/pglite-tests/0055_server_only_plan.test.mjs
// Runs VoidCard's own card migrations in PGlite (Postgres in WASM) with a minimal Supabase stand-in, applies
// 0055_vcard_server_only_plan.sql, then checks which columns an owner and the server can write.
import { readFileSync, readdirSync } from "node:fs";
const from = process.env.PGLITE ?? "@electric-sql/pglite";
const { PGlite } = await import(from);
const contrib = async (name) => (await import(process.env.PGLITE ? new URL(`contrib/${name}.js`, from).href : `${from}/contrib/${name}`))[name];
const extensions = { citext: await contrib("citext"), pg_trgm: await contrib("pg_trgm"), pgcrypto: await contrib("pgcrypto") };

const migration = (name) => readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), "utf8");
// Everything before 0055, in order, except what needs parts only hosted Supabase has: the demo card's
// seed (0024), storage (0028) and pg_cron (0031). None of them touch the card tables' rules.
const SKIP = ["0024", "0028", "0031"];
const EARLIER = readdirSync(new URL("../migrations/", import.meta.url))
  .filter((file) => file.endsWith(".sql") && file < "0055" && !SKIP.includes(file.slice(0, 4)))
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

const NEWCOMER = "cccccccc-0000-4000-8000-000000000003";

async function voidcard() {
  const db = new PGlite({ extensions });
  await db.exec(STUB);
  await db.exec(`insert into auth.users (id) values ('${OWNER}'), ('${STRANGER}'), ('${NEWCOMER}');
    insert into public.profiles (id) values ('${OWNER}'), ('${STRANGER}'), ('${NEWCOMER}');`);
  for (const name of EARLIER) {
    try { await db.exec(migration(name)); } catch (e) { throw new Error(`${name}: ${e.message}`); }
  }
  await db.exec(`insert into public.vcard_profile_ext (user_id, username) values ('${OWNER}', 'owner'), ('${STRANGER}', 'stranger');`);
  return db;
}

// What the app saves with the owner's own access: updateManagedProfile() in apps/web/lib/profiles.ts, plus
// the notification and privacy settings. If a save starts sending another column, add it here and grant it.
const OWNER_SAVES = {
  username: "'renamed'",
  display_name: "'New name'",
  bio: "'New bio'",
  avatar_url: "'https://example.com/me.png'",
  theme: `'{"id":"ink"}'`,
  custom_css: "'a{}'",
  sections: `'[{"a":1}]'`,
  sections_draft: `'[{"a":2}]'`,
  published: "true",
  password_hash: "'hash'",
  scheduled_publish_at: "now()",
  is_indexable: "false",
  ai_indexing: "'disallow_all'",
  weekly_digest_enabled: "false",
};
const SERVER_ONLY = {
  plan: "'enterprise'",
  verified: "true",
  bonus_storage_bytes: "999999999999",
  remove_branding: "true",
  custom_font_url: "'https://example.com/f.woff2'",
  deleted_at: "now()",
  origin_site: "'example.com'",
};
const denied = (r) => /permission denied/.test(r.error ?? "");
const row = async (db, id) => (await db.query(`select * from public.vcard_profile_ext where user_id = '${id}'`)).rows[0];

const db = await voidcard();
const file = migration("0055_vcard_server_only_plan");
await db.exec(file);

// ---------- 1. The owner ----------
for (const [column, value] of Object.entries(SERVER_ONLY)) {
  const change = await as(db, "authenticated", OWNER, `update public.vcard_profile_ext set ${column} = ${value} where user_id = '${OWNER}'`);
  check(`the owner can't change ${column}`, denied(change), change.error ?? `changed ${change.affected}`);
  const first = await as(db, "authenticated", NEWCOMER, `insert into public.vcard_profile_ext (user_id, ${column}) values ('${NEWCOMER}', ${value})`);
  check(`...or start a card with ${column} set`, denied(first), first.error ?? `added ${first.affected}`);
}
for (const [column, value] of Object.entries(OWNER_SAVES)) {
  const change = await as(db, "authenticated", OWNER, `update public.vcard_profile_ext set ${column} = ${value} where user_id = '${OWNER}'`);
  check(`the owner still changes ${column}`, change.affected === 1, change.error ?? "");
}
{
  // The upsert PostgREST sends for .upsert(row, { onConflict: "user_id" }): every column sent is also set.
  const columns = Object.keys(OWNER_SAVES).filter((c) => !["username", "weekly_digest_enabled"].includes(c));
  const upsert = (id) => `insert into public.vcard_profile_ext (user_id, ${columns.join(", ")})
    values ('${id}', ${columns.map((c) => OWNER_SAVES[c]).join(", ")})
    on conflict (user_id) do update set user_id = excluded.user_id, ${columns.map((c) => `${c} = excluded.${c}`).join(", ")}`;
  const again = await as(db, "authenticated", OWNER, upsert(OWNER));
  check("the app's save works on a card that exists", again.affected === 1, again.error ?? "");
  const first = await as(db, "authenticated", NEWCOMER, upsert(NEWCOMER));
  check("...and on a first save", first.affected === 1, first.error ?? "");
  const made = await row(db, NEWCOMER);
  check("a first save starts on the free plan with no badge or extra storage", made?.plan === "free" && made.verified === false && Number(made.bonus_storage_bytes) === 0);
}
{
  const mine = await as(db, "authenticated", OWNER, `select * from public.vcard_profile_ext`);
  check("the owner still reads their own card, and only theirs", mine.rows.length === 1 && mine.rows[0].user_id === OWNER, mine.error ?? "");
  const theirs = await as(db, "authenticated", OWNER, `update public.vcard_profile_ext set bio = 'x' where user_id = '${STRANGER}'`);
  check("the owner can't change someone else's card", theirs.affected === 0, theirs.error ?? "");
  const handOver = await as(db, "authenticated", OWNER, `update public.vcard_profile_ext set user_id = '${OWNER.replace("a", "d")}' where user_id = '${OWNER}'`);
  check("the owner can't move their card to another person", /row-level security/.test(handOver.error ?? ""), handOver.error ?? "");
  const visitor = await as(db, "anon", null, `update public.vcard_profile_ext set bio = 'x'`);
  check("a visitor can't change a card", denied(visitor), visitor.error ?? "");
}

// ---------- 2. The server ----------
for (const [column, value] of Object.entries(SERVER_ONLY)) {
  const change = await as(db, "service_role", null, `update public.vcard_profile_ext set ${column} = ${value} where user_id = '${STRANGER}'`);
  check(`the server still changes ${column}`, change.affected === 1, change.error ?? "");
}

// ---------- 3. A column added later, running it twice, a database without the table ----------
{
  await db.exec(`alter table public.vcard_profile_ext add column added_later text`);
  const change = await as(db, "authenticated", OWNER, `update public.vcard_profile_ext set added_later = 'x' where user_id = '${OWNER}'`);
  check("a column added later is server-only until it is granted", denied(change), change.error ?? `changed ${change.affected}`);

  let error = null;
  try { await db.exec(file); } catch (e) { error = e.message; }
  check("it can run twice", !error, error ?? "");
  const empty = new PGlite({ extensions });
  await empty.exec(STUB);
  try { await empty.exec(file); } catch (e) { error = e.message; }
  check("it runs where the table doesn't exist", !error, error ?? "");
}

console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
