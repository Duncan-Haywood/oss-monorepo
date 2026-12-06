// The receipts panel opens on the current year; when that year has no stock bought, it offers the
// nearest year that has some (GET /inventory/receipts/proof `yearsWithStock`), even one older than the
// three years in its list. 26-empty-years.spec.ts covers the Sales and estimate pages.
import { expect, test } from "@playwright/test";
import { nav, signUpWithShop } from "./helpers";

test("the receipts panel offers the nearest year with stock, outside its three-year list", async ({
  page,
  baseURL,
}) => {
  const { orgId } = await signUpWithShop(page, { tag: "receipts-year", shop: "Spring Catch-Up" });
  const year = new Date().getFullYear();
  const old = year - 3; // outside the receipts panel's three-year list
  const item = await page.request.post(`/api/orgs/${orgId}/inventory/items`, {
    headers: { Origin: baseURL ?? "" },
    data: { title: "Brass lamp", acquiredDate: `${old}-04-02`, costCents: 1200 },
  });
  expect(item.status()).toBe(201);

  await nav(page, "Inventory");
  const empty = page.getByTestId("proof-empty");
  await expect(empty).toContainText(`No stock bought in ${year} is in the books.`);
  await empty.getByRole("button", { name: `Show ${old}` }).click();
  await expect(page.getByRole("combobox", { name: "Year" })).toHaveValue(String(old));
  await expect(empty).toHaveCount(0);
  await expect(page.getByText(`bought in ${old} with a cost have a`)).toBeVisible();
});
