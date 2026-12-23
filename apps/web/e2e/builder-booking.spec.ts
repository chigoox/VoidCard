import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";

const STORAGE = "e2e/.auth/user.json";
const HAS_AUTH = existsSync(STORAGE);

test.describe("builder — booking section", () => {
  test.skip(!HAS_AUTH, "Auth storage state not available (run e2e:auth-setup).");
  test.use({ storageState: STORAGE });

  test("can add a booking section, configure it, and save a draft", async ({ page }) => {
    await page.goto("/edit");

    const rows = page.locator('[data-testid^="canvas-section-"]');
    const before = await rows.count();

    await page.getByTestId("add-section-trigger").click();
    await page.getByTestId("add-booking").click();

    const newRow = page.getByTestId("section-inspector");
    const slugInput = newRow.locator('[data-testid^="booking-slug-"]');
    await expect(slugInput).toBeVisible();
    await slugInput.fill("demo-handle");
    await expect(slugInput).toHaveValue("demo-handle");

    // "Book on my page" (native) is the default: heading field, no frame height.
    await expect(newRow.getByPlaceholder("Book an appointment")).toBeVisible();
    await expect(newRow.locator("select").first()).toHaveValue("native");
    // The username is checked against Boox right away.
    await expect(newRow.getByRole("status").first()).toBeVisible();

    await page.locator('[data-testid="save-draft"]:visible').click();
    await expect(rows).toHaveCount(before + 1);
  });
});
