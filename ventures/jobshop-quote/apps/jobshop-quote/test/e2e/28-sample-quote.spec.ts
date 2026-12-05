// The whole "try it with nothing set up" path in the browser: a new shop opens the sample RFQ, adds
// the sample rate card from its banner, confirms both parts and quotes them, and sees every line
// priced without typing a blank, an operation or a rate. The worker side (blanks, operations, no
// issues) is test/worker/sample-rate-card.test.ts; this spec checks what the visitor actually sees.
import { expect, test } from "@playwright/test";
import { card, signUpWithShop } from "./helpers";

test("the sample RFQ quotes to priced lines with nothing typed", async ({ page }) => {
  await signUpWithShop(page, { tag: "samplequote", shop: "E2E Sample Quote Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  await page.getByTestId("try-sample-rfq").click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  const rfqUrl = page.url();

  await page.getByRole("link", { name: "Add the sample rate card" }).click();
  await page.waitForURL(/\/rate-card$/);
  await page.getByTestId("add-sample-rate-card").click();
  await expect(page.getByTestId("sample-rate-card-notice")).toBeVisible();

  await page.goto(rfqUrl);
  const quoteButton = page.getByRole("button", { name: /^Quote \d+ confirmed parts?$/ });
  for (const part of [/^SMP-1001/, /^SMP-2002/]) {
    const c = card(page, part);
    await c.getByRole("button", { name: "Confirm" }).click();
    await expect(c.getByText("confirmed", { exact: true })).toBeVisible();
  }
  await expect(quoteButton).toHaveText("Quote 2 confirmed parts");
  await quoteButton.click();

  await page.waitForURL(/\/quotes\/[^/]+$/);
  const bracket = card(page, /^SMP-1001/);
  const spacer = card(page, /^SMP-2002/);
  for (const line of [bracket, spacer]) {
    await expect(line.getByText("priced", { exact: true })).toBeVisible();
    await expect(line.getByText("needs inputs")).toHaveCount(0);
  }
  // The sample machines run one shift a day, so the lead time is planned rather than "can't plan".
  const lead = card(page, "Lead time from shop load");
  await expect(lead.getByText("10 pcs:", { exact: false })).toBeVisible();
  await expect(lead.getByText(/can't plan/)).toHaveCount(0);
  // The sample operations say their times are made up, and the line says its rates are.
  await expect(
    bracket.locator('input[value="Op 10 profile, pockets and holes (sample time)"]'),
  ).toBeVisible();
  await expect(
    spacer.locator('input[value="Op 10 turn, drill, part off (sample time)"]'),
  ).toBeVisible();
  await expect(bracket.getByText(/made up for the sample/).first()).toBeVisible();

  // Worked by hand from src/shared/sample-rate-card.ts (markups are 0% on a new shop):
  //  bracket, qty 10 (Qty: 10, 50, 100 in the sample RFQ):
  //   material  4 x 2.5 x 0.5 = 5 in³ x 0.0975 lb/in³ = 0.4875 lb x $5.00 x 1.10 scrap
  //             = $2.68125 a part, $26.81 for 10 (above the $25 minimum)
  //   setup     60 + 30 = 90 min on the $100/h mill = $150.00, once per break
  //   run       8 + 3 = 11 min a part x 10 = 110 min at $100/h = $183.33
  //   anodize   $2.00 a part x 10 = $20, lot minimum $150.00
  //  spacer, qty 250:
  //   setup     45 min on the $90/h lathe = $67.50
  //   run       1.5 min a part x 250 = 375 min at $90/h = $562.50
  //   passivate $1.00 a part x 250 = $250.00 (above the $100 lot minimum)
  const bracketRows = bracket.locator("table tbody tr");
  await expect(bracketRows).toHaveCount(3);
  const b10 = bracketRows.nth(0).locator("td");
  await expect(b10.nth(0)).toHaveText("10");
  await expect(b10.nth(1)).toHaveText("$26.81");
  await expect(b10.nth(2)).toHaveText("$150.00");
  await expect(b10.nth(3)).toHaveText("$183.33");
  await expect(b10.nth(4)).toHaveText("$150.00");

  const spacerRows = spacer.locator("table tbody tr");
  await expect(spacerRows).toHaveCount(1);
  const s250 = spacerRows.nth(0).locator("td");
  await expect(s250.nth(0)).toHaveText("250");
  await expect(s250.nth(2)).toHaveText("$67.50");
  await expect(s250.nth(3)).toHaveText("$562.50");
  await expect(s250.nth(4)).toHaveText("$250.00");
  if (process.env.SAMPLE_QUOTE_SHOT) {
    await page.screenshot({ path: process.env.SAMPLE_QUOTE_SHOT, fullPage: true });
  }
});
