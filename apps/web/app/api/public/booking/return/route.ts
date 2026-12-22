import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { SITE_URL } from "@/lib/seo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/public/booking/return?to=<url>
 * Stripe → VoidCard → the customer's original page on a custom domain.
 * Only redirects to VoidCard itself or an active custom domain, so this is
 * not an open redirect.
 */
export async function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get("to") ?? "";
  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.redirect(SITE_URL);
  }
  // Stripe appends booked/appt to *our* URL, not to `to`; carry them over.
  const here = new URL(req.url);
  for (const key of ["booked", "appt", "booking"]) {
    const v = here.searchParams.get(key);
    if (v) target.searchParams.set(key, v);
  }
  const site = new URL(SITE_URL);
  if (target.origin === site.origin) return NextResponse.redirect(target);
  if (target.protocol !== "https:") return NextResponse.redirect(SITE_URL);
  try {
    const { data } = await createAdminClient()
      .from("vcard_custom_domains")
      .select("hostname")
      .eq("hostname", target.hostname)
      .eq("status", "active")
      .maybeSingle();
    if (data?.hostname) return NextResponse.redirect(target);
  } catch {
    // fall through
  }
  return NextResponse.redirect(SITE_URL);
}
