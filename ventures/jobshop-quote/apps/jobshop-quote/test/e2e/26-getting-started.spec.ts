// A new shop lands on the quote log with the getting-started checklist: 0 of 4 done, the rate card
// first, and "Do this next" opens it. The sample RFQ leaves the RFQ step open. "Hide" keeps it away
// in this browser. The rules are unit tested (src/shared/getting-started.test.ts) and the counts per
// shop in test/worker/getting-started.test.ts.
import { expect, test } from "@playwright/test";
import { signUpWithShop } from "./helpers";

test("a new shop sees the getting-started checklist and its next step", async ({ page }) => {
  await signUpWithShop(page, { tag: "started", shop: "E2E Started Shop" });
  await page.getByRole("link", { name: "Quote log" }).click();
  const card = page.getByTestId("getting-started");
  await expect(card).toContainText("0 of 4 done");
  await expect(card.locator('[data-step="rate-card"]')).toHaveAttribute("data-done", "false");
  if (process.env.GETTING_STARTED_SHOT) {
    await page.screenshot({ path: process.env.GETTING_STARTED_SHOT, fullPage: true });
  }

  // The sample RFQ does not tick the RFQ step.
  await page.getByRole("link", { name: "RFQs" }).click();
  await page.getByTestId("try-sample-rfq").click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await page.getByRole("link", { name: "Quote log" }).click();
  await expect(card.locator('[data-step="rfq"]')).toContainText("The sample RFQ does not count");

  await card.getByRole("link", { name: "Do this next" }).click();
  await page.waitForURL(/\/rate-card$/);

  await page.getByRole("link", { name: "Quote log" }).click();
  await card.getByRole("button", { name: "Hide" }).click();
  await expect(card).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("getting-started")).toHaveCount(0);
});
