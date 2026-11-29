// First article with several parts on one sheet: the inspector lists three serial numbers, each row
// gets a result box per part, a part out of its limits rejects the row by name, and the CSV carries
// a Results column per serial number (shared/fai-parts.ts, fai-results judgeParts).
import { expect, test } from "@playwright/test";
import { drawingPdf } from "../fixtures/drawing-pdf";
import { card, field, signUpWithShop } from "./helpers";

const EMAIL = `From: Dana Ortiz <dana.ortiz@example-robotics.test>
Company: Example Robotics LLC

Please quote the attached drawing. FAI on the first three pieces.

Part number: BRK-1001 Rev B
Qty: 25`;

test("three parts on one sheet are judged per part and land in the CSV", async ({ page }) => {
  await signUpWithShop(page, { tag: "faiparts", shop: "E2E Parts Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("RFQ - bracket, FAI on three pieces");
  await field(newRfq, "Paste the RFQ email").fill(EMAIL);
  await field(newRfq, "Drawings and attachments").setInputFiles([
    {
      name: "BRK-1001.pdf",
      mimeType: "application/pdf",
      buffer: drawingPdf({
        titleBlock: ["DWG NO: BRK-1001 REV B", "MATERIAL: 6061-T6 ALUMINUM", "3.250 ±.005"],
      }),
    },
  ]);
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await page.getByRole("link", { name: "Inspect first article" }).click();
  await page.waitForURL(/\/first-article$/);

  await page.getByLabel("Serial number of part 1").fill("001");
  await page.getByTestId("fai-add-part").click();
  await page.getByTestId("fai-add-part").click();
  await page.getByLabel("Serial number of part 2").fill("002");
  await page.getByLabel("Serial number of part 3").fill("003");

  const hole = page.getByRole("row").filter({ hasText: "3.250 ±.005" });
  const no = ((await hole.locator("td").first().textContent()) ?? "").trim();
  await page.getByLabel(`result for ${no}, S/N 001`).fill("3.2505");
  await page.getByLabel(`result for ${no}, S/N 002`).fill("3.2510");
  await page.getByLabel(`result for ${no}, S/N 003`).fill("3.2561");
  await expect(hole).toContainText("S/N 003: 3.2561 is over the upper limit 3.255");
  await expect(page.getByTestId("fai-parts-summary")).toContainText(
    "S/N 003: 0 accepted, 1 rejected",
  );
  // The rejecting part gets its own nonconformance number box; the accepted ones do not.
  await expect(page.getByLabel(`nonconformance number for ${no}, S/N 001`)).toHaveCount(0);
  await page.getByLabel(`nonconformance number for ${no}, S/N 003`).fill("NCR-31");
  await expect(hole).not.toContainText("enter a nonconformance number");

  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel(`result for ${no}, S/N 003`)).toHaveValue("3.2561");

  const csvHref =
    (await page.getByRole("link", { name: /Form 3 \(CSV\)/ }).getAttribute("href")) ?? "";
  const csv = await (await page.request.get(csvHref)).text();
  expect(csv).toContain("Results (S/N 001),Results (S/N 002),Results (S/N 003)");
  expect(csv).toContain(",3.2505,3.2510,3.2561,");
  expect(csv).toContain(",,,NCR-31,");

  // Taking part 2 off moves part 3's result up a place.
  await page.getByTestId("fai-remove-part-2").click();
  await expect(page.getByLabel(`result for ${no}, S/N 003`)).toHaveValue("3.2561");
  await expect(page.getByLabel(`result for ${no}, S/N 001`)).toHaveValue("3.2505");
  await expect(page.getByLabel(`result for ${no}, S/N 002`)).toHaveCount(0);
  await expect(page.getByLabel(`nonconformance number for ${no}, S/N 003`)).toHaveValue("NCR-31");
});
