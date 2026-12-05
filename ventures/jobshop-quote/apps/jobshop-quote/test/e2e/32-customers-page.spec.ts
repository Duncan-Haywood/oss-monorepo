// The Customers page: one row per company quoted (spellings that differ only in case and spacing are
// one), with its quotes and win rate; opening a row lists its quotes and saves the bill-to that the
// quote page's address card then shows. The counting is src/shared/customers.test.ts and the API,
// roles and tenancy test/worker/customers.test.ts; this spec checks what the estimator sees.
import { expect, test } from "@playwright/test";
import type { QuoteDetailDto, RateCardDto } from "../../src/shared/api";
import { addBasicRateCard, api, card, field, signUpWithShop } from "./helpers";

test("lists each customer once and saves an address from the list", async ({ page, baseURL }) => {
  const { orgId, orgPath } = await signUpWithShop(page, {
    tag: "customers",
    shop: "E2E Customers",
  });
  await addBasicRateCard(page);
  const base = baseURL ?? "";
  const call = <T>(method: string, path: string, data?: unknown) =>
    api<T>(page.request, base, method, `/api/orgs/${orgId}${path}`, data);
  const rc = await call<RateCardDto>("GET", "/rate-card");

  const sentQuote = async (customerCompany: string, part: string) => {
    const q = await call<QuoteDetailDto>("POST", "/quotes", { customerCompany });
    await call("POST", `/quotes/${q.id}/lines`, {
      partNumber: part,
      revision: "A",
      inputs: {
        quantities: [10],
        material: {
          materialId: rc.materials[0]?.id as string,
          blank: { shape: "weight", weightLb: 2 },
          partsPerStock: null,
        },
        operations: [
          {
            machineId: rc.machines[0]?.id as string,
            label: "OP10",
            setupMinutes: 60,
            cycleMinutesPerPart: 12,
          },
        ],
      },
    });
    await call("POST", `/quotes/${q.id}/send`);
    return q.id;
  };
  const won = await sentQuote("Alpha Fixtures", "C-P1");
  await call("POST", `/quotes/${won}/outcome`, { outcome: "won", poNumber: "PO-1" });
  const lost = await sentQuote("alpha  fixtures", "C-P2");
  await call("POST", `/quotes/${lost}/outcome`, { outcome: "lost", reason: "Price" });
  const open = await sentQuote("Beta Machining Inc", "C-P3");

  await page.goto(orgPath);
  await page.getByRole("link", { name: "Customers", exact: true }).click();
  const list = card(page, "Customers");
  const rows = list.locator("tbody > tr");
  await expect(rows).toHaveCount(2);
  // Newest first: Beta, then the two Alpha quotes as one customer at 1 of 2 won.
  await expect(rows.nth(0)).toContainText("Beta Machining Inc");
  await expect(rows.nth(1)).toContainText("alpha fixtures");
  await expect(rows.nth(1)).toContainText("50%");
  await expect(rows.nth(1)).toContainText("1 of 2");

  await list.getByRole("searchbox", { name: "Search customers" }).fill("beta");
  await expect(rows).toHaveCount(1);
  await list.getByRole("searchbox", { name: "Search customers" }).fill("");

  await list.getByRole("button", { name: "Beta Machining Inc" }).click();
  await expect(list.getByRole("link", { name: /^Q-\d+$/ })).toHaveCount(1);
  await field(list, "Bill to").fill("12 Plant Rd\nDayton, OH 45402");
  await list.getByRole("button", { name: "Save address" }).click();
  await expect(list.getByText("Saved", { exact: true })).toBeVisible();

  // The quote's own address card reads the same saved address.
  await page.goto(`${orgPath}/quotes/${open}`);
  await expect(field(card(page, /Beta Machining Inc: address/), "Bill to")).toHaveValue(
    "12 Plant Rd\nDayton, OH 45402",
  );
});
