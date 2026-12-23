// Run from the repo root:  npm i --no-save @electric-sql/pglite && node supabase/pglite-tests/0056_read_only_keys_and_referrals.test.mjs
// Runs VoidCard's own card migrations in PGlite (Postgres in WASM) with a minimal Supabase stand-in, applies
// 0056_vcard_read_only_keys_and_referrals.sql, then checks who can read and write API keys and referrals.
import { readFileSync, readdirSync } from "node:fs";
const from = process.env.PGLITE ?? "@electric-sql/pglite";
const { PGlite } = await import(from);
const contrib = async (name) => (await import(process.env.PGLITE ? new URL(`contrib/${name}.js`, from).href : `${from}/contrib/${name}`))[name];
const extensions = { citext: await contrib("citext"), pg_trgm: await contrib("pg_trgm"), pgcrypto: await contrib("pgcrypto") };

const migration = (name) => readFileSync(new URL(`../migrations/${name}.sql`, import.meta.url), "utf8");
// Everything before 0056, in order, except what needs parts only hosted Supabase has: the demo card's
// seed (0024), storage (0028) and pg_cron (0031). None of them touch the card tables' rules.
const SKIP = ["0024", "0028", "0031"];
const EARLIER = readdirSync(new URL("../migrations/", import.meta.url))
  .filter((file) => file.endsWith(".sql") && file < "0056" && !SKIP.includes(file.slice(0, 4)))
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

const db = new PGlite({ extensions });
await db.exec(STUB);
await db.exec(`insert into auth.users (id) values ('${OWNER}'), ('${STRANGER}');
  insert into public.profiles (id) values ('${OWNER}'), ('${STRANGER}');`);
for (const name of EARLIER) {
  try { await db.exec(migration(name)); } catch (e) { throw new Error(`${name}: ${e.message}`); }
}
await db.exec(`
  insert into public.vcard_api_keys (user_id, name, prefix, hash) values
    ('${OWNER}', 'Mine', 'vk_mine', 'h1'), ('${STRANGER}', 'Theirs', 'vk_theirs', 'h2');
  insert into public.vcard_referrals (referrer_id, code) values ('${OWNER}', 'MINE'), ('${STRANGER}', 'THEIRS');`);
const file = migration("0056_vcard_read_only_keys_and_referrals");
await db.exec(file);

const TABLES = [
  {
    name: "vcard_api_keys",
    owner: "user_id",
    what: "API key",
    columns: "id, prefix, name, last_used_at, created_at, revoked_at", // what the account page asks for
    change: "scopes = '{read,write}'",
    add: (id) => `(user_id, name, prefix, hash) values ('${id}', 'New', 'vk_new', 'h3')`,
  },
  {
    name: "vcard_referrals",
    owner: "referrer_id",
    what: "referral",
    columns: "id, code, status, reward_cents",
    change: "status = 'converted'",
    add: (id) => `(referrer_id, code) values ('${id}', 'NEW')`,
  },
];
const denied = (r) => /permission denied/.test(r.error ?? "");

for (const { name, owner, what, columns, change, add } of TABLES) {
  const table = `public.${name}`;
  for (const [who, role, sub] of [["the owner", "authenticated", OWNER], ["a visitor", "anon", null]]) {
    const changed = await as(db, role, sub, `update ${table} set ${change}`);
    check(`${who} can't change an existing ${what}`, denied(changed), changed.error ?? `changed ${changed.affected}`);
    const added = await as(db, role, sub, `insert into ${table} ${add(OWNER)}`);
    check(`${who} can't add one directly`, denied(added), added.error ?? `added ${added.affected}`);
    const removed = await as(db, role, sub, `delete from ${table}`);
    check(`${who} can't delete one directly`, denied(removed), removed.error ?? `deleted ${removed.affected}`);
    const emptied = await as(db, role, sub, `truncate ${table}`);
    check(`${who} can't empty the table`, denied(emptied), emptied.error ?? "emptied");
  }

  const mine = await as(db, "authenticated", OWNER, `select ${owner} as who, ${columns} from ${table}`);
  check(`the owner still reads their own ${what}, and only theirs`, mine.rows.length === 1 && mine.rows[0].who === OWNER, mine.error ?? `${mine.rows.length} rows`);
  const visitor = await as(db, "anon", null, `select id from ${table}`);
  check(`a visitor reads no ${what}`, visitor.rows.length === 0, visitor.error ?? "");

  const added = await as(db, "service_role", null, `insert into ${table} ${add(OWNER)}`);
  check(`the server still adds one`, added.affected === 1, added.error ?? "");
  const changed = await as(db, "service_role", null, `update ${table} set ${change} where ${owner} = '${OWNER}'`);
  check(`the server still changes one`, changed.affected === 2, changed.error ?? "");
}

{
  let error = null;
  try { await db.exec(file); } catch (e) { error = e.message; }
  check("it can run twice", !error, error ?? "");
  const again = await as(db, "authenticated", OWNER, `update public.vcard_api_keys set name = 'x'`);
  check("...and still holds", denied(again), again.error ?? "");
  const empty = new PGlite({ extensions });
  await empty.exec(STUB);
  try { await empty.exec(file); } catch (e) { error = e.message; }
  check("it runs where the tables don't exist", !error, error ?? "");
}

console.log(failures ? `\n${failures} FAILED` : "\nall passed");
process.exit(failures ? 1 : 0);
