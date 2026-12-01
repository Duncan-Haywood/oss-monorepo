// The Schedule C page's "one rate" box filled from the rate saved with the year's estimated-tax figures
// (routes/tax.tsx), so line 9 here matches the rate an earlier year's Form 8829 carryover is priced at
// (test/worker/form-8829-carryover.test.ts). Every member reads the rate alone
// (test/worker/estimate-settings.test.ts); this checks the owner's page in the browser, and that typing a
// rate replaces the saved one.
import { expect, test } from "@playwright/test";
import { labelled, nav, signUpWithShop } from "./helpers";

test("the worksheet's rate box starts at the year's saved rate", async ({ page, baseURL }) => {
  const { orgId } = await signUpWithShop(page, { tag: "saved-rate", shop: "Mile Marker Resale" });
  const year = new Date().getFullYear();
  const saved = await page.request.put(
    `/api/orgs/${orgId}/reports/estimated-tax/settings/${year}`,
    {
      headers: { Origin: baseURL ?? "" },
      data: {
        filing: "single",
        wages: 0,
        otherIncome: 0,
        withholding: 0,
        priorYearTax: null,
        priorAgiOver150k: false,
        mileageRate: 20,
        paid: [0, 0, 0, 0],
      },
    },
  );
  expect(saved.ok()).toBe(true);

  await nav(page, "Schedule C worksheet");
  const box = labelled(page, "One rate for every trip (¢/mile, optional)");
  await expect(box).toHaveValue("20");
  await expect(page.getByTestId("saved-mileage-rate")).toHaveText(
    `Saved with your ${year} estimated-tax figures`,
  );
  // The downloads carry the same rate as the page.
  await expect(page.getByRole("link", { name: "Download CSV" })).toHaveAttribute(
    "href",
    /mileageRate=20(&|$)/,
  );

  // A typed rate replaces it, and the note goes.
  await box.fill("35");
  await expect(page.getByTestId("saved-mileage-rate")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Download CSV" })).toHaveAttribute(
    "href",
    /mileageRate=35(&|$)/,
  );
});
