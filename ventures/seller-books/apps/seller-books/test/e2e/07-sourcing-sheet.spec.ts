// A reseller's own sourcing spreadsheet, saved as CSV, on the Inventory page: the preview writes
// nothing and names each skipped line with its reason, the import adds the items and links the Etsy
// order that was already in the books by SKU, and the same sheet again adds nothing. The figures are
// the ones test/worker/inventory-import.test.ts checks on the same fixture.
import { expect, test } from "@playwright/test";
import { card, fixture, importReport, nav, signUpWithShop } from "./helpers";

test("a sourcing sheet previews, imports, links an earlier order by SKU, and does not import twice", async ({
  page,
}) => {
  await signUpWithShop(page, { tag: "sheet", shop: "Spreadsheet Resale" });
  // The Etsy order for VASE-03 (sold 2026-05-02) is in the books before its item is.
  await importReport(page, "Etsy: Orders file (EtsySoldOrders)", "etsy-sold-orders.csv");
  await expect(page.getByText(/other charges? imported|sales? imported/).first()).toBeVisible();

  await nav(page, "Inventory");
  const sheet = card(page, "Import your sourcing sheet");
  await sheet.getByLabel("Sourcing sheet (CSV)").setInputFiles(fixture("sourcing-sheet.csv"));
  await sheet.getByRole("button", { name: "Preview" }).click();
  // Vase $4.00, three jeans sharing the $10.00 row total, Pyrex $1,015.50, coat $12.00.
  await expect(
    sheet.getByText(/^Would add 6 items costing \$1,041\.50 from \d+ rows\./),
  ).toBeVisible();
  await expect(sheet.getByText(/1 earlier sale would be linked by SKU/)).toBeVisible();
  await expect(sheet.getByText(/Columns read: .*Unit cost ← "Unit Cost"/)).toBeVisible();
  // Five lines are skipped, each with its line number and a reason.
  await expect(sheet.locator("li")).toHaveCount(5);
  await expect(sheet.locator("li").first()).toContainText(/^Line \d+: \S/);
  // Nothing is in the books yet.
  await expect(card(page, "Items").getByRole("row", { name: /Blue glass vase/ })).toHaveCount(0);

  await sheet.getByRole("button", { name: "Import 6 items" }).click();
  await expect(sheet.getByText(/^Added 6 items costing \$1,041\.50/)).toBeVisible();
  const items = card(page, "Items");
  await expect(items.getByRole("row", { name: /Blue glass vase/ })).toBeVisible();
  await expect(items.getByRole("row", { name: /Pyrex bowl/ })).toContainText("$1,015.50");
  await expect(items.getByRole("row", { name: /Levi's 501 jeans/ })).toHaveCount(3);

  // The same file again: everything is already in the books, so there is nothing to import.
  await sheet.getByLabel("Sourcing sheet (CSV)").setInputFiles(fixture("sourcing-sheet.csv"));
  await sheet.getByRole("button", { name: "Preview" }).click();
  await expect(
    sheet.getByText(/^Would add 0 items costing \$0\.00 .* 6 already in your books/),
  ).toBeVisible();
  await expect(sheet.getByRole("button", { name: /^Import \d+ items$/ })).toHaveCount(0);
});

// The sheet's receipt column (sourcing-row-receipt): files chosen with the sheet are matched by name in the
// preview, kept with the lot or the row's item on import, and the year's proof counts them as covered.
test("receipt files named in a sourcing sheet are kept with their lot and item", async ({
  page,
}) => {
  await signUpWithShop(page, { tag: "sheet-receipts", shop: "Receipt Resale" });
  await nav(page, "Inventory");
  const sheet = card(page, "Import your sourcing sheet");
  const csv = [
    "Item,Cost,Date Bought,Lot,Receipt",
    "Wool coat,30.00,2026-03-04,Estate sale,estate-0304.pdf",
    "Lamp,,2026-03-04,Estate sale,",
    "Pyrex bowl,6.00,2026-03-05,,pyrex.jpg",
    "Mug,1.00,2026-03-06,,mug.pdf",
  ].join("\n");
  await sheet.getByLabel("Sourcing sheet (CSV)").setInputFiles({
    name: "sheet.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  const jpeg = Buffer.alloc(64, 7);
  jpeg.set([0xff, 0xd8, 0xff, 0xe0]);
  await sheet.getByLabel(/Receipt files the sheet names/).setInputFiles([
    {
      name: "estate-0304.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n% estate\n%%EOF\n"),
    },
    { name: "PYREX.JPG", mimeType: "image/jpeg", buffer: jpeg },
  ]);
  await sheet.getByRole("button", { name: "Preview" }).click();
  await expect(
    sheet.getByText("3 receipt files named for new purchases; 2 of them among the files you chose"),
  ).toBeVisible();
  await expect(
    sheet.getByText(/Not among the chosen files, so not to be attached: mug\.pdf/),
  ).toBeVisible();

  await sheet.getByRole("button", { name: "Import 4 items" }).click();
  await expect(sheet.getByText("Kept 2 receipts with their purchases.")).toBeVisible();
  const proof = page.locator("section").filter({ hasText: "Receipts for what you paid" });
  // The lot's receipt covers its two items, the bowl has its own, the mug has none.
  await expect(proof).toContainText("3 of 4");
  await expect(page.getByRole("row", { name: /Estate sale/ }).first()).toContainText("1 receipt");
});
