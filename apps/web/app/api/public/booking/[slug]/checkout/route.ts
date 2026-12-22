import { NextResponse } from "next/server";
import { z } from "zod";
import { BOOX_SLUG_RE, booxFetch } from "@/lib/boox/publicBooking";
import { rateLimits } from "@/lib/rate-limit";
import { SITE_URL } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  serviceId: z.string().min(1).max(80),
  addonIds: z.array(z.string().max(80)).max(10).default([]),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  now: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/).max(40),
  customer: z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email().max(160),
    phone: z.string().trim().min(7).max(32),
  }),
  returnUrl: z.string().url().max(500),
});

/**
 * Boox only sends customers back to VoidCard's own origin, so pages served on
 * a custom domain return through /api/public/booking/return, which bounces
 * the customer back to their original page after checking the domain.
 */
function toSiteReturnUrl(raw: string) {
  const site = new URL(SITE_URL);
  const target = new URL(raw);
  if (target.origin === site.origin) return target.toString();
  const bounce = new URL("/api/public/booking/return", site);
  bounce.searchParams.set("to", target.toString());
  return bounce.toString();
}

/** POST /api/public/booking/{booxUsername}/checkout — starts a Boox deposit checkout for the chosen slot. */
export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!BOOX_SLUG_RE.test(slug)) return NextResponse.json({ error: "bad_slug" }, { status: 400 });

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "0.0.0.0";
  const rl = await rateLimits.bookingCheckout.limit(`booking:${ip}:${slug}`);
  if (!rl.success) {
    return NextResponse.json({ error: "rate_limited", message: "Too many attempts. Please wait a few minutes." }, { status: 429 });
  }

  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    const field = parsed.error.issues[0]?.path.join(".") ?? "";
    const message = field.startsWith("customer.email")
      ? "Please enter a valid email."
      : field.startsWith("customer.phone")
        ? "Please enter a valid phone number."
        : field.startsWith("customer.name")
          ? "Please enter your name."
          : "Something's missing. Please check your booking.";
    return NextResponse.json({ error: "invalid", message }, { status: 400 });
  }

  let returnUrl: string;
  try {
    returnUrl = toSiteReturnUrl(parsed.data.returnUrl);
  } catch {
    return NextResponse.json({ error: "bad_return_url" }, { status: 400 });
  }

  try {
    const res = await booxFetch(`/${encodeURIComponent(slug)}/checkout`, {
      method: "POST",
      body: JSON.stringify({ ...parsed.data, returnUrl }),
      timeoutMs: 15000,
    });
    const body = (await res.json().catch(() => null)) as { url?: string; message?: string; error?: string } | null;
    if (!res.ok || !body?.url) {
      return NextResponse.json(
        { error: body?.error ?? "checkout_failed", message: body?.message ?? "Couldn't start checkout. Please try again." },
        { status: res.ok ? 502 : res.status },
      );
    }
    if (!/^https:\/\/checkout\.stripe\.com\//.test(body.url)) {
      return NextResponse.json({ error: "bad_upstream" }, { status: 502 });
    }
    return NextResponse.json({ url: body.url });
  } catch {
    return NextResponse.json({ error: "boox_unreachable", message: "Booking is temporarily unavailable." }, { status: 502 });
  }
}
