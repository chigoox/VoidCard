import { getBooxBaseUrl } from "./sso";

/** Boox owner usernames: same charset boox accepts in its public booking API. */
export const BOOX_SLUG_RE = /^[A-Za-z0-9._-]{1,64}$/;

export type BooxService = {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  durationMinutes: number;
  category: string;
  isAddon: boolean;
  image: string | null;
};

export type BooxBookingProfile = {
  owner: { userName: string; name: string; heading: string; logo: string | null };
  services: BooxService[];
  addons: BooxService[];
  depositCents: number;
  currency: string;
  intervalMinutes: number;
  rules: { minNoticeHours: number; maxDaysAhead: number; cancelWindowHours: number };
  openDays: string[];
  terms: { title: string; body: string }[];
  acceptsBookings: boolean;
};

/** Server-side fetch to boox's public booking API with a hard timeout. */
export async function booxFetch(path: string, init?: RequestInit & { timeoutMs?: number }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init?.timeoutMs ?? 8000);
  try {
    return await fetch(`${getBooxBaseUrl()}/api/public/booking${path}`, {
      ...init,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "x-ed5-client": "vcard",
        // Boox only starts checkouts for trusted ED5 servers (VoidCard rate-limits per visitor).
        ...(process.env.ED5_SERVICE_SECRET ? { Authorization: `Bearer ${process.env.ED5_SERVICE_SECRET}` } : {}),
        ...(init?.headers ?? {}),
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Boox only sends customers back to VoidCard's own origin, so a page served on
 * a custom domain returns through /api/public/booking/return?to=…, which
 * bounces the customer back after checking the domain.
 */
export function toSiteReturnUrl(raw: string, siteUrl: string) {
  const site = new URL(siteUrl);
  const target = new URL(raw);
  if (target.origin === site.origin) return target.toString();
  const bounce = new URL("/api/public/booking/return", site);
  bounce.searchParams.set("to", target.toString());
  return bounce.toString();
}
