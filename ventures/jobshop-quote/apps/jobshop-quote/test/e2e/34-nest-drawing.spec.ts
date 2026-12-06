// E2E: the nest behind a sheet-metal line's parts-per-sheet count, drawn on the quote line. A 4 × 2
// in DXF flat pattern on a material priced by the sheet (12 × 24 in, 0.25 in gap) gets its count
// from the nest (src/shared/nest.ts); the drawing shows that many parts, the line keeps a count the
// estimator types instead, and "Use N per sheet" puts the nest's count back.
import { expect, test } from "@playwright/test";
import { dxf, lwpolyline } from "../../../../packages/cad-features/test/helpers/dxf-writer";
import { nestYield } from "../../src/shared/nest";
import { card, field, RFQ_EMAIL, signUpWithShop } from "./helpers";

function plateDxf(): Buffer {
  const text = dxf(
    [
      lwpolyline(
        "CUT",
        [
          [0, 0],
          [4, 0],
          [4, 2],
          [0, 2],
        ],
        true,
      ),
    ],
    { insunits: 1 },
  );
  return Buffer.from(text);
}

test("a per-sheet line draws its nest and puts the nest's count back", async ({ page }) => {
  const expected = nestYield(4, 2, { widthIn: 12, lengthIn: 24, gapIn: 0.25 });
  if (!expected) throw new Error("the nest must fit");
  const n = expected.partsPerSheet;

  await signUpWithShop(page, { tag: "nest", shop: "E2E Nest Sheet Metal" });

  const materials = card(page, "Materials");
  await field(materials, "Name").fill("CRS 16 ga, 12 x 24");
  await field(materials, "Priced").selectOption("per_stock");
  await field(materials, "$ per piece").fill("20");
  await field(materials, "Sheet width (in)").fill("12");
  await field(materials, "Sheet length (in)").fill("24");
  await field(materials, "Nest gap (in)").fill("0.25");
  await materials.getByRole("button", { name: "Add material" }).click();
  await expect(materials.getByRole("cell", { name: "CRS 16 ga, 12 x 24" })).toBeVisible();

  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("RFQ - plate flat pattern");
  await field(newRfq, "Paste the RFQ email").fill(RFQ_EMAIL);
  await field(newRfq, "Drawings and attachments").setInputFiles({
    name: "BRK-1001.dxf",
    mimeType: "application/dxf",
    buffer: plateDxf(),
  });
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await expect(card(page, "Source").getByRole("link", { name: "BRK-1001.dxf" })).toBeVisible();

  const part = card(page, /^BRK-1001/);
  await field(part, "Rate-card material").selectOption({ label: "CRS 16 ga, 12 x 24" });
  await part.getByRole("button", { name: "Confirm" }).click();
  await expect(part.getByText("confirmed", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Quote 1 confirmed part" }).click();
  await page.waitForURL(/\/quotes\/[^/]+$/);

  const ql = card(page, /^BRK-1001/);
  const perSheet = field(ql, "Parts per stock piece");
  await expect(perSheet).toHaveValue(String(n));
  const drawing = ql.getByTestId("nest-drawing");
  await expect(drawing.getByRole("img", { name: `Nest: ${n} parts on the sheet` })).toBeVisible();
  // The sheet plus one rectangle per part.
  await expect(drawing.locator("rect")).toHaveCount(n + 1);
  await expect(drawing.getByText(`${n} parts per 12 × 24 in sheet, 0.25 in gap`)).toBeVisible();
  const use = drawing.getByRole("button", { name: `Use ${n} per sheet` });
  await expect(use).toHaveCount(0);

  // A count the estimator types stays; the drawing offers the nest's count back.
  await perSheet.fill("10");
  await expect(use).toBeVisible();
  await use.click();
  await expect(perSheet).toHaveValue(String(n));
  await expect(use).toHaveCount(0);
});
