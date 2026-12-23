import { describe, expect, it } from "vitest";
import { BOOX_SLUG_RE, toSiteReturnUrl } from "@/lib/boox/publicBooking";
import { Section as SectionSchema } from "@/lib/sections/types";

const SITE = "https://vcard.ed5enterprise.com";

describe("toSiteReturnUrl", () => {
  it("keeps VoidCard URLs as they are", () => {
    expect(toSiteReturnUrl(`${SITE}/u/maya?x=1`, SITE)).toBe(`${SITE}/u/maya?x=1`);
  });

  it("routes custom-domain pages through the return bounce", () => {
    const out = new URL(toSiteReturnUrl("https://maya.studio/", SITE));
    expect(out.origin).toBe(SITE);
    expect(out.pathname).toBe("/api/public/booking/return");
    expect(out.searchParams.get("to")).toBe("https://maya.studio/");
  });
});

describe("BOOX_SLUG_RE", () => {
  it("accepts Boox usernames and rejects paths", () => {
    expect(BOOX_SLUG_RE.test("gloss.hair_studio-1")).toBe(true);
    expect(BOOX_SLUG_RE.test("../admin")).toBe(false);
    expect(BOOX_SLUG_RE.test("a b")).toBe(false);
    expect(BOOX_SLUG_RE.test("")).toBe(false);
  });
});

describe("booking section schema", () => {
  const base = { id: "3f1c2a4e-8b5d-4c6f-9a7e-1d2b3c4d5e6f", type: "booking", visible: true };

  it("keeps saved sections without a mode on the embed (pre-native behaviour)", () => {
    const parsed = SectionSchema.parse({ ...base, props: { ownerSlug: "gloss" } });
    expect(parsed.type === "booking" && parsed.props.mode).toBe("embed");
  });

  it("accepts the native widget when chosen (the editor sets it for new sections)", () => {
    const parsed = SectionSchema.parse({ ...base, props: { ownerSlug: "gloss", mode: "native" } });
    expect(parsed.type === "booking" && parsed.props.mode).toBe("native");
  });

  it("keeps existing embed/button sections working", () => {
    for (const mode of ["embed", "button"] as const) {
      const parsed = SectionSchema.parse({ ...base, props: { ownerSlug: "gloss", mode } });
      expect(parsed.type === "booking" && parsed.props.mode).toBe(mode);
    }
  });

  it("accepts example services for showcase pages", () => {
    const parsed = SectionSchema.parse({
      ...base,
      props: { ownerSlug: "gloss", samples: { services: [{ name: "Silk press", priceCents: 8500, durationMinutes: 90 }] } },
    });
    expect(parsed.type === "booking" && parsed.props.samples?.depositCents).toBe(2500);
  });
});

describe("dashboard booking helpers", async () => {
  const { formatBooxDate, hasBookingSection } = await import("@/lib/boox/format");
  it("formats boox wall-clock dates", () => {
    expect(formatBooxDate("03-15-27 02:30 pm")).toBe("Mon, Mar 15 · 2:30 PM");
    expect(formatBooxDate("12-01-26 09:00 am")).toBe("Tue, Dec 1 · 9:00 AM");
    expect(formatBooxDate("not a date")).toBe("not a date");
  });
  it("detects a booking section in live or draft sections", () => {
    expect(hasBookingSection([{ type: "link" }], [{ type: "booking" }])).toBe(true);
    expect(hasBookingSection([{ type: "link" }], null)).toBe(false);
  });
});

describe("booking hardening", async () => {
  const { BOOX_SLUG_RE: RE, clampWallNow } = await import("@/lib/boox/publicBooking");
  it("rejects dot-only slugs that would become path segments", () => {
    expect(RE.test(".")).toBe(false);
    expect(RE.test("..")).toBe(false);
    expect(RE.test(".hidden")).toBe(false);
    expect(RE.test("gloss.hair")).toBe(true);
  });
  it("keeps real local clocks and replaces implausible ones", () => {
    const now = Date.UTC(2027, 2, 15, 12, 0);
    expect(clampWallNow("2027-03-15T04:00", now)).toBe("2027-03-15T04:00"); // UTC-8
    expect(clampWallNow("2027-03-16T01:30", now)).toBe("2027-03-16T01:30"); // UTC+13:30
    expect(clampWallNow("2000-01-01T00:00", now)).toBe("2027-03-16T02:00");
    expect(clampWallNow(null, now)).toBe("2027-03-16T02:00");
  });
});
