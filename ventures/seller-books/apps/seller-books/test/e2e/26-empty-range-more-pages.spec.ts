// The Sales, Quarterly estimates and Inventory pages say why they are empty, as the P&L and the
// worksheet do (25-empty-range.spec.ts): a new shop's Sales page points at the first import, and the
// estimates and the receipts panel, which open on the current year, offer the year the books are in.
import { expect, test } from "@playwright/test";
import { labelled, nav, signUpWithShop } from "./helpers";

test("sales, estimates and the receipts panel say why they are empty and offer the right year", async ({
  page,
  baseURL,
}) => {
  const { orgId } = await signUpWithShop(page, { tag: "empty-more", shop: "Spring Catch-Up" });
  const year = new Date().getFullYear();
  const last = year - 1;
  const old = year - 3; // outside the receipts panel's three-year list
  const hint = page.getByTestId("empty-range");

  await nav(page, "Sales");
  await expect(hint).toHaveAttribute("data-kind", "no-books");
  await expect(hint).toContainText("No sales yet");
  await expect(hint.getByRole("link", { name: "Import your first report" })).toBeVisible();

  await nav(page, "Quarterly estimates");
  await expect(hint).toHaveAttribute("data-kind", "no-books");
  await expect(hint).toContainText("Nothing imported yet");

  const headers = { Origin: baseURL ?? "" };
  const expense = await page.request.post(`/api/orgs/${orgId}/expenses`, {
    headers,
    data: { date: `${last}-09-20`, category: "supplies", amountCents: 2450, vendor: "Uline" },
  });
  expect(expense.ok()).toBe(true);
  const item = await page.request.post(`/api/orgs/${orgId}/inventory/items`, {
    headers,
    data: { title: "Brass lamp", acquiredDate: `${old}-04-02`, costCents: 1200 },
  });
  expect(item.status()).toBe(201);

  await page.reload();
  await expect(hint).toHaveAttribute("data-kind", "elsewhere");
  await expect(hint).toContainText(`No sales, charges, expenses or trips in ${year}.`);
  await hint.getByRole("button", { name: `Show ${last}` }).click();
  await expect(labelled(page, "Tax year")).toHaveValue(String(last));
  await expect(hint).toHaveCount(0);

  await nav(page, "Inventory");
  const empty = page.getByTestId("proof-empty");
  await expect(empty).toContainText(`No stock bought in ${year} is in the books.`);
  await empty.getByRole("button", { name: `Show ${old}` }).click();
  await expect(page.getByRole("combobox", { name: "Year" })).toHaveValue(String(old));
  await expect(empty).toHaveCount(0);
  await expect(page.getByText(`bought in ${old} with a cost have a`)).toBeVisible();
});
