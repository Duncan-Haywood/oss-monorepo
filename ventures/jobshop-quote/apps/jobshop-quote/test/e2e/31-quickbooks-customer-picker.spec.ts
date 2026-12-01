// The won quote's QuickBooks card, connected: the customer field offers the company's own customers,
// says whether the name the send would use is in the books, and suggests the books' spelling of the
// same company with one click, so a send does not add "Alpha Fixtures" beside "Alpha Fixtures, LLC".
// The worker side (the list, roles, the send to a picked job) is test/worker/quickbooks.test.ts and
// the matching rules src/shared/qbo-customer.test.ts; this spec checks what the estimator sees.
import { expect, test } from "@playwright/test";
import type { QuickBooksCustomersDto, QuoteDetailDto, RateCardDto } from "../../src/shared/api";
import { addBasicRateCard, api, card, field, signUpWithShop } from "./helpers";

test("the send card suggests the books' spelling of the customer and sends to it", async ({
  page,
  baseURL,
}) => {
  const { orgId, orgPath } = await signUpWithShop(page, {
    tag: "qb-picker",
    shop: "E2E QuickBooks Picker",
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
  const firstId = await wonQuote("Alpha Fixtures, LLC", "QB-P1");
  const secondId = await wonQuote("Alpha Fixtures", "QB-P2");

  // Connect the fake QuickBooks company (its consent page is our own callback).
  const { url } = await call<{ url: string }>("POST", "/quickbooks/connect");
  await page.goto(url);

  // The first quote's company is new to the empty books: the card says the send adds it.
  await page.goto(`${orgPath}/quotes/${firstId}`);
  const qb = card(page, "QuickBooks");
  await expect(qb.getByText("“Alpha Fixtures, LLC” is not in your QuickBooks yet")).toBeVisible();
  await qb.getByRole("button", { name: "Send to QuickBooks" }).click();
  await expect(qb.getByText("In QuickBooks", { exact: true })).toBeVisible();

  // The second quote spells the company without "LLC": the card offers the books' name.
  await page.goto(`${orgPath}/quotes/${secondId}`);
  const qb2 = card(page, "QuickBooks");
  const name = field(qb2, "Customer, as in your QuickBooks");
  await expect(name).toHaveAttribute("list", /qbo-customers-/);
  await expect(qb2.getByText("“Alpha Fixtures” is not in your QuickBooks")).toBeVisible();
  // The suggestions list the books' customers for the field.
  await expect(qb2.locator("datalist option")).toHaveCount(1);
  await expect(qb2.locator("datalist option").first()).toHaveAttribute(
    "value",
    "Alpha Fixtures, LLC",
  );
  await qb2.getByRole("button", { name: "Use “Alpha Fixtures, LLC”" }).click();
  await expect(name).toHaveValue("Alpha Fixtures, LLC");
  await expect(qb2.getByText("is in your QuickBooks; the invoice goes to it")).toBeVisible();

  // Typing a job the books lack says so before the send would refuse it.
  await name.fill("Alpha Fixtures, LLC:Line 9");
  await expect(qb2.getByText("Your QuickBooks has no job")).toBeVisible();
  await name.fill("Alpha Fixtures, LLC");

  await qb2.getByRole("button", { name: "Send to QuickBooks" }).click();
  await expect(qb2.getByText("In QuickBooks", { exact: true })).toBeVisible();

  // Still one customer in the books: the second invoice went to the first one.
  const list = await call<QuickBooksCustomersDto>("GET", "/quickbooks/customers");
  expect(list.customers.map((c) => c.name)).toEqual(["Alpha Fixtures, LLC"]);
});
