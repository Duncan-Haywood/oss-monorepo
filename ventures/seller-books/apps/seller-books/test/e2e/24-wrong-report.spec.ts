// A first upload left on the form's default report (eBay): the page names the report the file is, and one
// click imports it as that report.
import { expect, test } from "@playwright/test";
import { fixture, labelled, nav, signUpWithShop } from "./helpers";

test("a Poshmark file uploaded as eBay is named, and imported as Poshmark in one click", async ({
  page,
}) => {
  await signUpWithShop(page, { tag: "wrong-report", shop: "Closet Flip" });
  await nav(page, "Imports");
  await labelled(page, "CSV file").setInputFiles(fixture("poshmark-my-sales-report.csv"));
  await page.getByRole("button", { name: "Import", exact: true }).click();

  await expect(
    page.getByText(
      /This file looks like “Poshmark: My Sales Report”, not “eBay: Transaction report/,
    ),
  ).toBeVisible();
  await page.getByRole("button", { name: "Import as Poshmark: My Sales Report" }).click();

  await expect(page.getByText(/4 sales and 0 other charges imported/)).toBeVisible();
  await expect(labelled(page, "Report")).toHaveValue("poshmark_my_sales_report");
  await expect(page.getByRole("row", { name: /report|poshmark/i }).first()).toBeVisible();
});
