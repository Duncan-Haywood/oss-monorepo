// A new shop's empty RFQ list offers the sample RFQ: one click opens it already read into parts, with
// a banner saying it is invented, and "Remove the sample RFQ" takes it away again. The worker side
// (rules only, no allowance, email and QuickBooks refused, numbering) is test/worker/sample-rfq.test.ts.
import { expect, test } from "@playwright/test";
import { signUpWithShop } from "./helpers";

test("a new shop opens the sample RFQ from the empty list and removes it", async ({ page }) => {
  await signUpWithShop(page, { tag: "sample", shop: "E2E Sample Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  await expect(page.getByText("No RFQs yet.")).toBeVisible();

  await page.getByTestId("try-sample-rfq").click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  const banner = page.getByTestId("sample-rfq-banner");
  await expect(banner).toContainText("This is a sample RFQ");
  await expect(page.locator('input[value="SMP-1001"]').first()).toBeVisible();
  await expect(page.locator('input[value="SMP-2002"]').first()).toBeVisible();
  // Read by rules even though this server reads RFQs with (fake) AI: the badge says so.
  await expect(page.getByText("Read by rules")).toHaveCount(2);
  await expect(page.getByText("AI-extracted")).toHaveCount(0);
  if (process.env.SAMPLE_RFQ_SHOT) await page.screenshot({ path: process.env.SAMPLE_RFQ_SHOT });

  page.once("dialog", (d) => void d.accept());
  await banner.getByRole("button", { name: "Remove the sample RFQ" }).click();
  await page.waitForURL(/\/rfqs$/);
  await expect(page.getByText("No RFQs yet.")).toBeVisible();
  await expect(page.getByTestId("try-sample-rfq")).toBeVisible();
});
