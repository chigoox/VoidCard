import { NextResponse } from "next/server";
import { BOOX_SLUG_RE, booxFetch } from "@/lib/boox/publicBooking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/public/booking/{booxUsername} — services, add-ons and deposit for the native booking widget. */
export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!BOOX_SLUG_RE.test(slug)) return NextResponse.json({ error: "bad_slug" }, { status: 400 });
  try {
    const res = await booxFetch(`/${encodeURIComponent(slug)}`);
    const body = await res.json().catch(() => ({ error: "bad_upstream" }));
    return NextResponse.json(body, {
      status: res.status,
      headers: res.ok ? { "Cache-Control": "public, max-age=0, s-maxage=30, stale-while-revalidate=60" } : undefined,
    });
  } catch {
    return NextResponse.json({ error: "boox_unreachable" }, { status: 502 });
  }
}
