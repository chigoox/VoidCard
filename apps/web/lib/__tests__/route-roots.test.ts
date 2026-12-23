import { describe, expect, it } from "vitest";
import { readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { KNOWN_ROOTS } from "@/lib/route-roots";

// Public marketing/utility pages (matched by PUBLIC_ROUTES in proxy.ts).
const PUBLIC_ROOTS = new Set([
  "ai-policy", "ai.txt", "changelog", "contact", "customers", "domain-not-found", "embed.js",
  "examples", "llms.txt", "offline", "press", "pricing", "privacy", "roadmap", "shop", "terms",
  "trust", "try", "why-voidcard", "login", "signup", ".well-known",
]);

function topLevelRouteDirs(appDir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(appDir)) {
    const full = join(appDir, name);
    if (!statSync(full).isDirectory() || name.startsWith("_")) continue;
    if (/^\(.+\)$/.test(name)) out.push(...topLevelRouteDirs(full)); // route group: its children are top-level
    else out.push(name);
  }
  return out;
}

describe("proxy route classification", () => {
  it("every top-level app/ route is either auth-gated or deliberately public", () => {
    const dirs = topLevelRouteDirs(resolve(__dirname, "../../app"));
    const unclassified = dirs.filter((d) => !KNOWN_ROOTS.has(d) && !PUBLIC_ROOTS.has(d));
    // If this fails: add the folder to KNOWN_ROOTS (lib/route-roots.ts) if signed-out
    // visitors should go to /login, or to PUBLIC_ROOTS here + PUBLIC_ROUTES in proxy.ts.
    expect(unclassified).toEqual([]);
  });
});
