import { getBooxBaseUrl } from "./sso";

/** Boox owner usernames: same charset boox accepts in its public booking API. */
/** Must start with a letter/digit, so "." / ".." can never become a path segment. */
export const BOOX_SLUG_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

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
export async function booxFetch(path: string, init?: RequestInit & { timeoutMs?: number; withServiceSecret?: boolean }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), init?.timeoutMs ?? 8000);
  const { withServiceSecret: _omit, timeoutMs: _t, ...rest } = init ?? {};
  try {
    return await fetch(`${getBooxBaseUrl()}/api/public/booking${path}`, {
      ...rest,
      signal: controller.signal,
      cache: "no-store",
      headers: {
        "Content-Type": "application/json",
        "x-ed5-client": "vcard",
        // The service secret is attached only where asked for (checkout), which
        // VoidCard rate-limits per visitor; public reads go without it.
        ...(init?.withServiceSecret && process.env.ED5_SERVICE_SECRET ? { Authorization: `Bearer ${process.env.ED5_SERVICE_SECRET}` } : {}),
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

/**
 * The widget sends the customer's local wall clock ("YYYY-MM-DDTHH:mm") so
 * slots match what they see. Any real time zone is within ±14h of UTC; a value
 * outside that window is either broken or an attempt to dodge minimum-notice
 * rules, so it's replaced with the earliest plausible wall clock (UTC+14).
 */
export function clampWallNow(raw: string | null | undefined, nowMs = Date.now()): string {
  const fmt = (ms: number) => new Date(ms).toISOString().slice(0, 16);
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(String(raw ?? ""));
  if (m) {
    const asUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
    if (Math.abs(asUtc - nowMs) <= 14.5 * 3600_000) return fmt(asUtc);
  }
  return fmt(nowMs + 14 * 3600_000);
}
