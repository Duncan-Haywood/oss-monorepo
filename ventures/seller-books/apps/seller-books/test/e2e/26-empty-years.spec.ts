// The quarterly estimate page opens on last year until its January payment is due, and says when a year
// holds no books (routes/estimated-tax.tsx, shared/due-dates.ts estimateYearOn); the Sales page says
// how sales get there instead of showing bare table headers (routes/imports.tsx).
import { expect, test } from "@playwright/test";
import { labelled, nav, signUpWithShop } from "./helpers";

test("a new shop's Sales page points at the first import", async ({ page }) => {
  await signUpWithShop(page, { tag: "no-sales", shop: "Empty Rack Resale" });
  await nav(page, "Sales");
  const card = page.getByTestId("no-sales");
  await expect(card).toContainText("No sales yet");
  await expect(card.getByRole("link", { name: "import a report" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "Platform" })).toBeHidden();
  await page.getByLabel("Only orders without an item").check();
  await expect(card).toContainText("Every order is linked to an inventory item.");
});

test("in early January the estimate page shows last year's January payment", async ({
  page,
  baseURL,
}) => {
  // The browser's clock only: the server still runs on today's date.
  await page.clock.setFixedTime(new Date("2027-01-05T12:00:00"));
  const { orgId } = await signUpWithShop(page, { tag: "jan-estimate", shop: "January Flips" });
  const added = await page.request.post(`/api/orgs/${orgId}/expenses`, {
    headers: { Origin: baseURL ?? "" },
    data: { date: "2026-06-15", category: "supplies", amountCents: 1299, vendor: "Uline" },
  });
  expect(added.ok()).toBe(true);

  await nav(page, "Quarterly estimates");
  await expect(labelled(page, "Tax year")).toHaveValue("2026");
  const due = page.getByTestId("last-year-due");
  await expect(due).toContainText("2026's last payment is due 2027-01-15");
  const hint = page.getByTestId("empty-range");
  await expect(hint).toHaveCount(0);

  await due.getByRole("button", { name: "Show 2027" }).click();
  await expect(labelled(page, "Tax year")).toHaveValue("2027");
  await expect(due).toHaveCount(0);
  await expect(hint).toContainText("No sales, charges, expenses or trips in 2027.");
  await hint.getByRole("button", { name: "Show 2026" }).click();
  await expect(labelled(page, "Tax year")).toHaveValue("2026");
  await expect(hint).toHaveCount(0);
});
