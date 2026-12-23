import { describe, expect, it } from "vitest";
import { calendarLinks } from "@/components/sections/BookingNativeClient";

describe("calendarLinks", () => {
  const b = { service: "Silk press, blow-out", date: "2027-03-15", time: "14:30", minutes: 90, business: "Gloss Hair" };

  it("builds a valid .ics with local start/end and escaped text", () => {
    const ics = decodeURIComponent(calendarLinks(b).ics.split(",").slice(1).join(","));
    expect(ics).toContain("BEGIN:VEVENT");
    expect(ics).toContain("DTSTART:20270315T143000");
    expect(ics).toContain("DTEND:20270315T160000");
    expect(ics).toContain("SUMMARY:Silk press\\, blow-out · Gloss Hair");
    expect(ics.split("\r\n").length).toBeGreaterThan(8);
  });

  it("builds a Google Calendar link", () => {
    const url = new URL(calendarLinks(b).google);
    expect(url.searchParams.get("dates")).toBe("20270315T143000/20270315T160000");
    expect(url.searchParams.get("text")).toBe("Silk press, blow-out · Gloss Hair");
  });

  it("defaults to an hour when the length is unknown", () => {
    expect(new URL(calendarLinks({ ...b, minutes: 0 }).google).searchParams.get("dates")).toBe("20270315T143000/20270315T153000");
  });
});
