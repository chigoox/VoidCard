import { test, expect } from "./fixtures";
import { randomUUID } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";
import type { Page } from "@playwright/test";
import { seedPrimaryProfile } from "./profile-seed";

/**
 * Native "Book on my page" flow on a real public profile. Boox itself is
 * mocked at the browser level (the widget calls VoidCard's
 * /api/public/booking/* proxies), so this runs without a Boox deployment.
 */

function loadEnv() {
  const values = new Map<string, string>();
  const envPath = resolve(process.cwd(), ".env.local");
  if (existsSync(envPath)) {
    for (const raw of readFileSync(envPath, "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      const eq = line.indexOf("=");
      if (!line || line.startsWith("#") || eq < 0) continue;
      values.set(line.slice(0, eq).trim(), line.slice(eq + 1).trim().replace(/^["']|["']$/g, ""));
    }
  }
  const url = values.get("NEXT_PUBLIC_SUPABASE_URL") ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = values.get("SUPABASE_SERVICE_ROLE_KEY") ?? process.env.SUPABASE_SERVICE_ROLE_KEY;
  return url && key ? { url, key } : null;
}
const ENV = loadEnv();

const BOOX_SLUG = "e2e-salon";
const svc = (i: number, name: string, dollars: number, min: number) => ({
  id: `SRV_${i}`, name, description: "", priceCents: dollars * 100, durationMinutes: min, category: "Hair", isAddon: false, image: null,
});
const PROFILE = {
  owner: { userName: BOOX_SLUG, name: "E2E Salon", heading: "", logo: null },
  services: [svc(1, "Silk press", 85, 90), svc(2, "Balayage", 220, 180), svc(3, "Waves", 95, 75), svc(4, "Trim", 60, 45), svc(5, "Treatment", 45, 30), svc(6, "Braids", 150, 240), svc(7, "Color", 120, 120)],
  addons: [{ ...svc(9, "Deep conditioning", 25, 15), isAddon: true }],
  depositCents: 2500, currency: "usd", intervalMinutes: 60,
  rules: { minNoticeHours: 2, maxDaysAhead: 45, cancelWindowHours: 24 },
  openDays: ["Tuesday"], terms: [], acceptsBookings: true,
};

async function mockBoox(page: Page) {
  const calls: Array<Record<string, unknown>> = [];
  await page.route(`**/api/public/booking/${BOOX_SLUG}`, (r) => r.fulfill({ json: PROFILE }));
  await page.route(`**/api/public/booking/${BOOX_SLUG}/slots**`, (r) => {
    const from = new URL(r.request().url()).searchParams.get("from")!;
    const [y, m, d] = from.split("-").map(Number);
    const slots: Record<string, string[]> = {};
    for (let i = 0; i < 14; i++) {
      const dt = new Date(y, m - 1, d + i);
      const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
      slots[key] = i % 3 === 2 ? [] : ["10:00", "11:00", "15:00"];
    }
    return r.fulfill({ json: { slots } });
  });
  await page.route(`**/api/public/booking/${BOOX_SLUG}/checkout`, (r) => {
    calls.push(JSON.parse(r.request().postData() ?? "{}"));
    if (calls.length === 1) {
      return r.fulfill({ status: 409, json: { error: "slot_taken", message: "That time was just taken. Please pick another." } });
    }
    return r.fulfill({ json: { url: "https://checkout.stripe.com/c/pay/e2e" } });
  });
  await page.route("https://checkout.stripe.com/**", (r) => r.fulfill({ contentType: "text/html", body: "<h1>Stripe</h1>" }));
  return calls;
}

test.describe("native booking", () => {
  test.skip(!ENV, "Supabase env missing for native booking E2E.");

  let userId: string | null = null;
  const username = `book${randomUUID().replaceAll("-", "").slice(0, 10)}`;

  test.beforeAll(async () => {
    const admin = createClient(ENV!.url, ENV!.key, { auth: { persistSession: false, autoRefreshToken: false } });
    const created = await admin.auth.admin.createUser({ email: `${username}@voidcard-test.dev`, password: `VoidCard-${randomUUID()}-A1!`, email_confirm: true });
    if (created.error) throw created.error;
    userId = created.data.user!.id;
    await seedPrimaryProfile(admin, {
      userId,
      username,
      displayName: "Booking E2E",
      published: true,
      sections: [
        { id: randomUUID(), type: "booking", visible: true, props: { provider: "boox", ownerSlug: BOOX_SLUG, mode: "native", theme: "onyx", height: 820, ctaLabel: "Book now", heading: "Book your chair" } },
      ],
    });
  });

  test.afterAll(async () => {
    if (!userId) return;
    const admin = createClient(ENV!.url, ENV!.key, { auth: { persistSession: false, autoRefreshToken: false } });
    await admin.from("vcard_profile_ext").delete().eq("user_id", userId);
    await admin.from("profiles").delete().eq("id", userId);
    await admin.auth.admin.deleteUser(userId);
  });

  test("pick service → time → details, recover from a taken slot, go to Stripe", async ({ page }) => {
    const calls = await mockBoox(page);
    await page.goto(`/u/${username}`);
    const widget = page.locator("[data-vc-booking]");
    if ((await widget.count()) === 0) test.skip(true, "Seeded profile has no sections on this schema.");

    // Long menus collapse to five.
    await expect(page.getByTestId("booking-service")).toHaveCount(5);
    await page.getByRole("button", { name: "Show all 7 services" }).click();
    await expect(page.getByTestId("booking-service")).toHaveCount(7);

    await page.getByTestId("booking-service").first().click();
    await page.getByRole("button", { name: /Deep conditioning/ }).click();
    await page.getByTestId("booking-time").nth(1).click();
    await page.getByTestId("booking-name").fill("Maya Brooks");
    await page.getByTestId("booking-email").fill("maya@example.com");
    await page.getByTestId("booking-phone").fill("404-555-0123");
    await expect(page.getByTestId("booking-submit")).toHaveText(/Pay \$25 deposit/);
    await page.getByTestId("booking-submit").click();

    // Taken slot: the reason stays visible and the customer picks again.
    await expect(widget.getByRole("alert")).toHaveText(/just taken/);
    await page.getByTestId("booking-time").first().click();
    await page.getByTestId("booking-submit").click();
    await page.waitForURL(/checkout\.stripe\.com/);

    expect(calls).toHaveLength(2);
    expect(calls[1]).toMatchObject({ serviceId: "SRV_1", addonIds: ["SRV_9"], time: "10:00", customer: { name: "Maya Brooks" } });
  });

  test("returning from Stripe shows the confirmation with calendar links", async ({ page }) => {
    await mockBoox(page);
    await page.goto(`/u/${username}`);
    if ((await page.locator("[data-vc-booking]").count()) === 0) test.skip(true, "Seeded profile has no sections on this schema.");
    await page.evaluate((slug) => sessionStorage.setItem(`vc-booking:${slug}`, JSON.stringify({ service: "Silk press", date: "2027-01-08", time: "14:30", minutes: 90, business: "E2E Salon" })), BOOX_SLUG);
    await page.goto(`/u/${username}?booked=1&appt=AP_e2e`);
    await expect(page.getByText("You're booked")).toBeVisible();
    await expect(page.getByText("Silk press")).toBeVisible();
    await expect(page.getByRole("link", { name: "Add to calendar" })).toHaveAttribute("href", /DTSTART%3A20270108T143000/);
    await expect(page).not.toHaveURL(/booked=1/);
  });
});
