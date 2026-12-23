import { test, expect } from "@playwright/test";
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

const STORAGE = "e2e/.auth/user.json";
const HAS_AUTH = existsSync(STORAGE);

test.describe("editor — bring in the /try draft", () => {
  test.skip(!HAS_AUTH, "Auth storage state not available (run e2e:auth-setup).");
  test.use({ storageState: STORAGE });

  test("offers the sandbox draft after sign-up and loads it", async ({ page }) => {
    await page.goto("/edit");
    await page.evaluate((id) => {
      window.localStorage.setItem("vc.try.draft.v2", JSON.stringify({
        version: 2,
        themeId: "onyx-gold",
        customCss: "",
        sections: [{ id, type: "link", visible: true, props: { label: "Built in Try", url: "https://example.com", style: "pill" } }],
      }));
    }, randomUUID());
    await page.reload();

    const offer = page.getByTestId("try-draft-offer");
    await expect(offer).toContainText("1 block");
    page.once("dialog", (d) => d.accept());
    await offer.getByRole("button", { name: "Use my draft" }).click();
    await expect(offer).toHaveCount(0);
    await expect(page.getByText("Built in Try").first()).toBeVisible();
    expect(await page.evaluate(() => window.localStorage.getItem("vc.try.draft.v2"))).toBeNull();
  });
});
