// The quote log's batch card with QuickBooks Online connected: each customer name in the file is
// checked against the company's own customer list, as the send card does, so an import file does
// not add "Alpha Fixtures" beside the books' "Alpha Fixtures, LLC". The matching rules are
// src/shared/qbo-customer.test.ts; the send card's version is 31-quickbooks-customer-picker.
import { expect, test } from "@playwright/test";
import type { QuoteDetailDto, RateCardDto } from "../../src/shared/api";
import { addBasicRateCard, api, card, signUpWithShop } from "./helpers";

test("the batch card checks each customer name against the connected books", async ({
  page,
  baseURL,
}) => {
  const { orgId, orgPath } = await signUpWithShop(page, {
    tag: "qb-batch-books",
    shop: "E2E QuickBooks Batch Books",
  });
  await addBasicRateCard(page);
  const base = baseURL ?? "";
  const call = <T>(method: string, path: string, data?: unknown) =>
    api<T>(page.request, base, method, `/api/orgs/${orgId}${path}`, data);
  const rc = await call<RateCardDto>("GET", "/rate-card");

  const wonQuote = async (customerCompany: string, part: string) => {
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
    await call("POST", `/quotes/${q.id}/outcome`, { outcome: "won", poNumber: `PO-${part}` });
    return q.id;
  };
  const sentId = await wonQuote("Alpha Fixtures, LLC", "QBB-1");

  // Connect the fake company and send the first quote, so the books hold "Alpha Fixtures, LLC".
  const { url } = await call<{ url: string }>("POST", "/quickbooks/connect");
  await page.goto(url);
  await page.goto(`${orgPath}/quotes/${sentId}`);
  const qb = card(page, "QuickBooks");
  await qb.getByRole("button", { name: "Send to QuickBooks" }).click();
  await expect(qb.getByText("In QuickBooks", { exact: true })).toBeVisible();

  // Two more won quotes for the file: one spelled without "LLC", one new customer.
  await wonQuote("Alpha Fixtures", "QBB-2");
  await wonQuote("Beta Gear", "QBB-3");

  await page.goto(orgPath);
  const batch = card(page, "Won quotes into QuickBooks, in one file");
  // A close name opens the names section and says how many to check.
  await expect(batch.getByText("1 to check against your books")).toBeVisible();
  await expect(batch.getByText("“Alpha Fixtures” is not in your QuickBooks")).toBeVisible();
  await expect(
    batch.getByText("“Beta Gear” is not in your QuickBooks yet: the Online file adds"),
  ).toBeVisible();
  const alpha = batch.getByLabel("QuickBooks name for Alpha Fixtures", { exact: true });
  await expect(alpha).toHaveAttribute("list", "qbo-batch-customers");

  await batch.getByRole("button", { name: "Use “Alpha Fixtures, LLC”" }).click();
  await expect(alpha).toHaveValue("Alpha Fixtures, LLC");
  await expect(batch.getByText("is in your QuickBooks; the invoice goes to it")).toBeVisible();
  await expect(batch.getByText("1 already there, 1 new")).toBeVisible();
});
