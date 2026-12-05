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
});

test("Sales, Inventory and Quarterly estimates say why they are empty", async ({
  page,
  baseURL,
}) => {
  const { orgId } = await signUpWithShop(page, { tag: "empty-pages", shop: "Old Stock Resale" });
  const year = new Date().getFullYear();
  const old = year - 4; // outside the receipts card's usual three years

  await nav(page, "Sales");
  const salesEmpty = page.getByTestId("sales-empty");
  await expect(salesEmpty).toContainText("No sales yet.");
  await expect(salesEmpty.getByRole("link", { name: "import a report" })).toBeVisible();
  await page.getByText("Only orders without an item").click();
  await expect(salesEmpty).toHaveText("Every order is linked to an inventory item.");

  await nav(page, "Inventory");
  await expect(page.getByTestId("items-empty")).toContainText("No items yet.");
  await expect(page.getByTestId("lots-empty")).toContainText("No lots yet.");
  await expect(page.getByTestId("proof-empty")).toHaveText(
    `No stock bought in ${year} is in the books.`,
  );

  const added = await page.request.post(`/api/orgs/${orgId}/inventory/items`, {
    headers: { Origin: baseURL ?? "" },
    data: { title: "Brass floor lamp", acquiredDate: `${old}-05-20`, costCents: 2500 },
  });
  expect(added.status()).toBe(201);

  await page.reload();
  await expect(page.getByTestId("items-empty")).toHaveCount(0);
  const proofEmpty = page.getByTestId("proof-empty");
  await expect(proofEmpty).toContainText(`Your stock was bought in ${old}.`);
  await proofEmpty.getByRole("button", { name: `Show ${old}` }).click();
  await expect(page.getByRole("combobox", { name: "Year" })).toHaveValue(String(old));
  await expect(proofEmpty).toHaveCount(0);
  await expect(page.getByText(`item bought in ${old} with a cost have a receipt`)).toBeVisible();

  // The estimate reads the books' dated rows (sales, charges, expenses, trips), not stock bought.
  const expense = await page.request.post(`/api/orgs/${orgId}/expenses`, {
    headers: { Origin: baseURL ?? "" },
    data: { date: `${old}-05-21`, category: "supplies", amountCents: 899, vendor: "Uline" },
  });
  expect(expense.ok()).toBe(true);
  await nav(page, "Quarterly estimates");
  const hint = page.getByTestId("empty-range");
  await expect(hint).toContainText(`No sales, charges, expenses or trips in ${year}.`);
  await hint.getByRole("button", { name: `Show ${old}` }).click();
  await expect(labelled(page, "Tax year")).toHaveValue(String(old));
  await expect(hint).toHaveCount(0);
});
