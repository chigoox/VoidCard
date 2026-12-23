import "server-only";

import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { findPublicProfileByUsername } from "@/lib/profiles";

const PUBLIC_PROFILE_REVALIDATE_SECONDS = 60;

export function publicProfileCacheTag(username: string) {
  return `public-profile:${username.trim().toLowerCase()}`;
}

export async function findCachedPublicProfileByUsername(username: string) {
  const normalized = username.trim().toLowerCase();
  // A failed lookup (missing server config, database down) should read as
  // "no such profile" and render the 404 page, not crash the route.
  return loadCached(normalized).catch((error: unknown) => {
    console.error("[public-profile] lookup failed", normalized, error);
    return null;
  });
}

function loadCached(normalized: string) {
  return unstable_cache(
    () => findPublicProfileByUsername(normalized),
    ["vcard-public-profile", normalized],
    {
      revalidate: PUBLIC_PROFILE_REVALIDATE_SECONDS,
      tags: [publicProfileCacheTag(normalized)],
    },
  )();
}

export function revalidatePublicProfile(usernameOrPath: string | null | undefined) {
  if (!usernameOrPath) return;
  const username = usernameOrPath.startsWith("/u/") ? usernameOrPath.slice(3) : usernameOrPath;
  const normalized = username.trim().toLowerCase();
  if (!normalized) return;
  revalidatePath(`/u/${normalized}`);
  revalidateTag(publicProfileCacheTag(normalized), "max");
}