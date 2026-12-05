// A new shop opens the sample RFQ on an empty rate card, follows the banner's link to add the sample
// rate card, and comes back to parts matched to it; the rate card marks each sample row and retires
// the ones left. The worker side is test/worker/sample-rate-card.test.ts.
import { expect, test } from "@playwright/test";
import { signUpWithShop } from "./helpers";

test("the sample RFQ's parts match once the sample rate card is added", async ({ page }) => {
  await signUpWithShop(page, { tag: "samplerates", shop: "E2E Sample Rates Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  await page.getByTestId("try-sample-rfq").click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  const rfqUrl = page.url();
  await expect(page.getByTestId("sample-rfq-rate-card-hint")).toBeVisible();

  await page.getByRole("link", { name: "Add the sample rate card" }).click();
  await page.waitForURL(/\/rate-card$/);
  await page.getByTestId("add-sample-rate-card").click();
  const notice = page.getByTestId("sample-rate-card-notice");
  await expect(notice).toContainText("6 rows carry a sample rate");
  await expect(page.getByText("sample rate", { exact: true })).toHaveCount(6);
  if (process.env.SAMPLE_RATES_SHOT) {
    await page.screenshot({ path: process.env.SAMPLE_RATES_SHOT, fullPage: true });
  }

  await page.goto(rfqUrl);
  await expect(page.getByTestId("sample-rfq-banner")).toBeVisible();
  await expect(page.getByTestId("sample-rfq-rate-card-hint")).toHaveCount(0);
  // Both parts now carry a rate-card material.
  const picked = page.locator("select").filter({ hasText: "6061-T6 aluminum plate" });
  await expect(picked.first()).toBeVisible();

  await page.getByRole("link", { name: "Rate card" }).click();
  page.once("dialog", (d) => void d.accept());
  await notice.getByRole("button", { name: "Retire the sample rows" }).click();
  await expect(notice).toHaveCount(0);
});
