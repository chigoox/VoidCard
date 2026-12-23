import { NextResponse } from "next/server";
import { BOOX_SLUG_RE, booxFetch, clampWallNow } from "@/lib/boox/publicBooking";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/public/booking/{booxUsername}/slots?from&days&now&service — free start times per day. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!BOOX_SLUG_RE.test(slug)) return NextResponse.json({ error: "bad_slug" }, { status: 400 });
  const src = new URL(req.url).searchParams;
  const qs = new URLSearchParams();
  for (const key of ["from", "days", "service"]) {
    const v = src.get(key);
    if (v && v.length <= 40) qs.set(key, v);
  }
  qs.set("now", clampWallNow(src.get("now")));
  try {
    const res = await booxFetch(`/${encodeURIComponent(slug)}/slots?${qs.toString()}`);
    const body = await res.json().catch(() => ({ error: "bad_upstream" }));
    return NextResponse.json(body, { status: res.status, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "boox_unreachable" }, { status: 502 });
  }
}
