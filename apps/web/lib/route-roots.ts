/**
 * Top-level route folders that require (or may require) sign-in. The proxy
 * sends signed-out visitors on these to /login; any other unknown first
 * segment renders the 404 page instead. lib/__tests__/route-roots.test.ts
 * fails when a new app/ folder isn't classified here or as public, so a new
 * protected area can't silently skip the redirect.
 */
export const KNOWN_ROOTS = new Set([
  "account", "cards", "contacts", "dashboard", "edit", "fonts", "insights", "links", "onboarding",
  "orders", "profiles", "settings", "share", "team", "variants", "admin", "api", "actions", "auth",
  "billing", "c", "embed", "exchange", "s", "u", "discover", "docs", "legal",
]);

