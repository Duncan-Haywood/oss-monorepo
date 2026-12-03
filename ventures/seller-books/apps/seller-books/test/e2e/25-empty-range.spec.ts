// An empty P&L or Schedule C worksheet says why (components/empty-range.tsx, shared/books-span.ts):
// a new shop is pointed at its first import, and a shop whose books are all in last year (tax season,
// when both pages still open on the current year) gets a one-click switch to that year.
import { expect, test } from "@playwright/test";
import { labelled, nav, signUpWithShop } from "./helpers";

test("empty report pages point at the first import, then at last year's books", async ({
  page,
  baseURL,
}) => {
  const { orgId } = await signUpWithShop(page, { tag: "empty-range", shop: "Last Year Resale" });
  const year = new Date().getFullYear();
  const last = year - 1;

  const hint = page.getByTestId("empty-range");
  await expect(hint).toHaveAttribute("data-kind", "no-books");
  await expect(hint).toContainText("Nothing imported yet");
  await expect(hint.getByRole("link", { name: "Import your first report" })).toBeVisible();

  // The Sales list says the same instead of bare headers, then comes back to the P&L.
  await nav(page, "Sales");
  await expect(page.getByTestId("no-sales")).toContainText("No sales in the books yet.");
  await expect(
    page.getByTestId("no-sales").getByRole("link", { name: "import a report" }),
  ).toBeVisible();
  await nav(page, "Profit & loss");

  const added = await page.request.post(`/api/orgs/${orgId}/expenses`, {
    headers: { Origin: baseURL ?? "" },
    data: { date: `${last}-06-15`, category: "supplies", amountCents: 1299, vendor: "Uline" },
  });
  expect(added.ok()).toBe(true);

  await page.reload();
  await expect(hint).toHaveAttribute("data-kind", "elsewhere");
  await expect(hint).toContainText(`No sales, charges or expenses in ${year}.`);
  await expect(hint).toContainText(`Your books run from ${last}-06-15 to ${last}-06-15.`);
  await hint.getByRole("button", { name: `Show ${last}` }).click();
  await expect(labelled(page, "From")).toHaveValue(`${last}-01-01`);
  await expect(labelled(page, "To")).toHaveValue(`${last}-12-31`);
  await expect(hint).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "By platform" })).toBeVisible();

  await nav(page, "Schedule C worksheet");
  await expect(hint).toContainText(`No sales, charges, expenses or trips in ${year}.`);
  await hint.getByRole("button", { name: `Show ${last}` }).click();
  await expect(labelled(page, "Tax year")).toHaveValue(String(last));
  await expect(hint).toHaveCount(0);

  // Quarterly estimates: the empty-year hint, or from January 1 to last year's fourth due date the
  // card for that payment instead; either one switches to last year.
  await nav(page, "Quarterly estimates");
  const offer = page.locator('[data-testid="empty-range"], [data-testid="last-year-payment"]');
  await expect(offer).toHaveCount(1);
  await offer.getByRole("button", { name: `Show ${last}` }).click();
  await expect(labelled(page, "Tax year")).toHaveValue(String(last));
  await expect(offer).toHaveCount(0);
});
