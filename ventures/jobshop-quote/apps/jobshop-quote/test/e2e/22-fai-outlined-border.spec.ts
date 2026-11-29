// First article on a drawing whose callouts are text but whose border's zone letters and numbers are
// glyph outlines (a CAD export that outlines its border font): the text gives no zones, so the
// screen offers to read the border by OCR in the browser (client/lib/ocr.ts readBorders, Tesseract
// in WebAssembly served by the app). The grid is saved with the sheet and the rows' zones come from
// it, in the Zone column's fill and in Form 3.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { card, field, signUpWithShop } from "./helpers";

const EMAIL = `From: Dana Ortiz <dana.ortiz@example-robotics.test>
Company: Example Robotics LLC

Please quote the attached drawing.

Part number: BRK-3001 Rev A
Qty: 25`;

const DRAWING = readFileSync(
  new URL("../fixtures/pdf/zoned-drawing-outlined-border.pdf", import.meta.url),
);

test("a border drawn as outlines is read in the browser and fills the rows' zones", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  const hosts = new Set<string>();
  page.on("request", (r) => hosts.add(new URL(r.url()).host));

  await signUpWithShop(page, { tag: "faiborder", shop: "E2E Border Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("RFQ - bracket with an outlined border");
  await field(newRfq, "Paste the RFQ email").fill(EMAIL);
  await field(newRfq, "Drawings and attachments").setInputFiles([
    { name: "BRK-3001.pdf", mimeType: "application/pdf", buffer: DRAWING },
  ]);
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await page.getByRole("link", { name: "Inspect first article" }).click();
  await page.waitForURL(/\/first-article$/);

  // No zones from the text: no fill offered, the border read is.
  await expect(page.getByTestId("fai-fill-zones")).toHaveCount(0);
  const reader = page.getByTestId("fai-border-reader");
  await expect(reader).toContainText("No zone letters and numbers were found");
  await page.getByTestId("fai-border-read").click();
  const result = page.getByTestId("fai-border-result");
  await expect(result).toBeVisible({ timeout: 120_000 });
  await expect(result).toContainText("Sheet 1: zones A to D by 1 to 8.");

  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await expect(page.getByTestId("fai-border-saved")).toBeVisible();
  const fill = page.getByTestId("fai-fill-zones");
  await expect(fill).toContainText("Fill 5 zones");
  await fill.click();
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();

  const sheetUrl = page.url().replace(/^https?:\/\/[^/]+\/app\//, "/api/orgs/");
  const sheet = (await (await page.request.get(sheetUrl)).json()) as {
    rows: { requirement: string; entry: { location?: string } }[];
    bordersRead: number[];
  };
  expect(sheet.bordersRead).toEqual([0]);
  const zone = (req: string) => sheet.rows.find((r) => r.requirement === req)?.entry.location;
  // Where each callout is drawn (scripts/fixtures/stroked-border-drawing.py).
  expect(zone("4.000 ±.005")).toBe("D7");
  expect(zone("1/4-20 UNC-2B")).toBe("C4");
  expect(zone("Ø.201 +.003/-.000")).toBe("B3");
  expect(zone("R.125 ±.010")).toBe("C6");

  // The drawing was read in the browser: nothing but the app's own origin was fetched.
  expect([...hosts]).toEqual([new URL(baseURL ?? "").host]);
});
