import { beforeEach, describe, expect, it, vi } from "vitest";

// Stands in for the database once migration 0054 is live. Visitors (and signed-in people looking at
// somebody else's card) get no rows with the public key; only the server's own key can read a card.
type Row = Record<string, unknown>;
const db = vi.hoisted(() => ({ rows: [] as Record<string, unknown>[] }));

function client(canRead: boolean) {
  return {
    from: () => {
      let found: Row[] = canRead ? db.rows : [];
      const query = {
        select: () => query,
        eq: (column: string, value: unknown) => {
          found = found.filter((row) => row[column] === value);
          return query;
        },
        is: (column: string, value: unknown) => {
          found = found.filter((row) => (row[column] ?? null) === value);
          return query;
        },
        // The real search covers the username, the name and the bio.
        textSearch: (_column: string, words: string) => {
          found = found.filter((row) => `${row.username} ${row.display_name} ${row.bio}`.toLowerCase().includes(words.toLowerCase()));
          return query;
        },
        order: () => query,
        limit: () => query,
        range: () => query,
        maybeSingle: async () => ({ data: found[0] ?? null, error: null }),
        then: (done: (answer: { data: Row[]; error: null }) => unknown) => Promise.resolve({ data: found, error: null }).then(done),
      };
      return query;
    },
  };
}

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client(false) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => client(true) }));

const { getDiscoverPayload } = await import("./discover");
const { loadPrimaryProfile } = await import("./profiles");
const { loadWalletProfile } = await import("./wallet");

const card = (changes: Row = {}): Row => ({
  user_id: "tony",
  username: "tony",
  display_name: "Tony",
  bio: "Fades and tapers",
  avatar_url: null,
  sections: [],
  sections_draft: [],
  theme: {},
  published: true,
  deleted_at: null,
  password_hash: null,
  verified: false,
  plan: "pro",
  is_indexable: true,
  ai_indexing: "allow",
  updated_at: "2026-12-01T00:00:00Z",
  ...changes,
});

beforeEach(() => {
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test");
  db.rows = [card()];
});

describe("cards once the public can't read the tables", () => {
  it("still lists published cards on Discover", async () => {
    const { results } = await getDiscoverPayload({});
    expect(results.map((result) => [result.username, result.bio])).toEqual([["tony", "Fades and tapers"]]);
  });

  it("still finds the owner's card for a request that has no signed-in visitor", async () => {
    expect((await loadPrimaryProfile("tony"))?.username).toBe("tony");
  });
});

describe("a card with a password", () => {
  beforeEach(() => {
    db.rows = [card({ password_hash: "scrypt$salt$hash", bio: "Private clients only" })];
  });

  it("keeps its bio off Discover", async () => {
    const { results } = await getDiscoverPayload({});
    expect(results.map((result) => [result.username, result.bio])).toEqual([["tony", null]]);
    expect(JSON.stringify(results)).not.toMatch(/Private clients|scrypt/);
  });

  it("can't be found on Discover by words in its bio", async () => {
    expect((await getDiscoverPayload({ query: "private clients" })).results).toEqual([]);
    expect((await getDiscoverPayload({ query: "tony" })).results).toHaveLength(1);
  });

  it("keeps its bio off a wallet pass", async () => {
    expect(await loadWalletProfile("tony")).toMatchObject({ username: "tony", bio: null });
  });
});

it("puts an open card's bio on its wallet pass", async () => {
  expect(await loadWalletProfile("tony")).toMatchObject({ bio: "Fades and tapers" });
});
