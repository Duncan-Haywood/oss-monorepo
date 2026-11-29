// First article on a scanned drawing: the scan has no text layer, so the inspector asks for an OCR
// read, which runs in the browser (Tesseract in WebAssembly, served by the app under /ocr/;
// client/lib/ocr.ts), lists the characteristics it found and adds the chosen ones as rows with
// their balloon on the callout. The ballooned drawing then draws them where they were read.
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { card, field, signUpWithShop } from "./helpers";

const EMAIL = `From: Dana Ortiz <dana.ortiz@example-robotics.test>
Company: Example Robotics LLC

Please quote the attached drawing (a scan of our print).

Part number: BRK-2001 Rev A
Qty: 25`;

const SCAN = readFileSync(new URL("../fixtures/pdf/bracket-drawing-scan.pdf", import.meta.url));
const SCAN_DOWN = readFileSync(
  new URL("../fixtures/pdf/bracket-drawing-scan-down.pdf", import.meta.url),
);

test("a scanned drawing's rows are read by OCR in the browser and ballooned on their callouts", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(180_000);
  // Nothing leaves the browser for the read: only the app's own origin is fetched.
  const hosts = new Set<string>();
  page.on("request", (r) => hosts.add(new URL(r.url()).host));

  await signUpWithShop(page, { tag: "faiocr", shop: "E2E Scan Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("RFQ - scanned bracket print");
  await field(newRfq, "Paste the RFQ email").fill(EMAIL);
  await field(newRfq, "Drawings and attachments").setInputFiles([
    { name: "BRK-2001-scan.pdf", mimeType: "application/pdf", buffer: SCAN },
  ]);
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await page.getByTestId("fai-scan-link").click();
  await page.waitForURL(/\/first-article$/);
  await expect(page.getByTestId("fai-scanned")).toBeVisible();

  await page.getByTestId("fai-ocr-read").click();
  const result = page.getByTestId("fai-ocr-result");
  await expect(result).toBeVisible({ timeout: 120_000 });
  await expect(result).toContainText("4.000 ±.005");
  // Printed up the sheet: read by the second pass, on the sheet turned a quarter.
  await expect(result).toContainText("2.200 ±.005");
  await expect(result).toContainText("Ø.201 +.003/-.000");
  await expect(result).toContainText("MATERIAL: 6061-T6 ALUMINUM");
  await expect(result).toContainText("unsure read");
  await expect(page.getByTestId("fai-ocr-fixed")).toContainText("→ ±.005");

  // Leave the finish line out; add the rest.
  await result.getByRole("checkbox", { name: "Add FINISH: CLEAR ANODIZE" }).uncheck();
  const add = page.getByTestId("fai-ocr-add");
  const label = (await add.textContent()) ?? "";
  const count = Number(/Add (\d+) row/.exec(label)?.[1]);
  expect(count).toBeGreaterThanOrEqual(10);
  await add.click();
  await expect(result).toHaveCount(0);
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();

  const sheetUrl = page.url().replace(/^https?:\/\/[^/]+\/app\//, "/api/orgs/");
  const sheet = (await (await page.request.get(sheetUrl)).json()) as {
    rows: {
      no: string;
      kind: string;
      requirement: string;
      lower: number | null;
      upper: number | null;
      entry: { at?: { page: number; x: number; y: number } };
    }[];
    byClick: string[];
  };
  expect(sheet.rows).toHaveLength(count);
  expect(sheet.rows.every((r) => r.kind === "added")).toBe(true);
  expect(sheet.rows.some((r) => r.requirement.startsWith("FINISH"))).toBe(false);
  const len = sheet.rows.find((r) => r.requirement === "4.000 ±.005");
  expect(len).toMatchObject({ lower: 3.995, upper: 4.005 });
  // Every row has its spot on the 797 x 618 point sheet, and the balloons are drawn there.
  for (const r of sheet.rows) {
    expect(r.entry.at?.page).toBe(0);
    expect(r.entry.at?.x).toBeGreaterThan(0);
    expect(r.entry.at?.x).toBeLessThan(798);
    expect(r.entry.at?.y).toBeGreaterThan(0);
    expect(r.entry.at?.y).toBeLessThan(619);
  }
  expect(sheet.byClick).toHaveLength(count);
  const pdf = await page.request.get(
    (await page.getByTestId("fai-ballooned").getAttribute("href")) ?? "",
    { headers: { Origin: baseURL ?? "" } },
  );
  expect(pdf.ok()).toBe(true);

  // A second read adds nothing twice: only the finish line left out is offered again.
  await page.getByTestId("fai-ocr-read").click();
  await expect(result).toBeVisible({ timeout: 120_000 });
  await expect(result.getByRole("checkbox")).toHaveCount(1);
  await expect(result).toContainText("FINISH: CLEAR ANODIZE");

  expect([...hosts]).toEqual([new URL(baseURL ?? "").host]);
});

test("text running down a scanned sheet is read by a third pass turned the other way, once", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signUpWithShop(page, { tag: "faiocrdown", shop: "E2E Scan Down Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("RFQ - scanned bracket print, height turned");
  await field(newRfq, "Paste the RFQ email").fill(EMAIL);
  await field(newRfq, "Drawings and attachments").setInputFiles([
    { name: "BRK-2001-scan-down.pdf", mimeType: "application/pdf", buffer: SCAN_DOWN },
  ]);
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await page.getByTestId("fai-scan-link").click();
  await page.waitForURL(/\/first-article$/);
  await page.getByTestId("fai-ocr-read").click();
  const result = page.getByTestId("fai-ocr-result");
  await expect(result).toBeVisible({ timeout: 120_000 });
  await expect(result).toContainText("4.000 ±.005");
  // Printed down the sheet on this copy: read by the third pass, and offered once.
  await expect(result.getByRole("checkbox", { name: /^Add 2\.200 ±\.005/ })).toHaveCount(1);
});

const SCAN_ANGLED = readFileSync(
  new URL("../fixtures/pdf/bracket-drawing-scan-angled.pdf", import.meta.url),
);

test("text along a 45° edge is read when the inspector asks for the angled reads, and ballooned where it is", async ({
  page,
}) => {
  test.setTimeout(300_000);
  await signUpWithShop(page, { tag: "faiocrangle", shop: "E2E Scan Angle Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("RFQ - scanned bracket print, height at 45 degrees");
  await field(newRfq, "Paste the RFQ email").fill(EMAIL);
  await field(newRfq, "Drawings and attachments").setInputFiles([
    { name: "BRK-2001-scan-angled.pdf", mimeType: "application/pdf", buffer: SCAN_ANGLED },
  ]);
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await page.getByTestId("fai-scan-link").click();
  await page.waitForURL(/\/first-article$/);

  // The three quarter-turn reads miss it.
  await page.getByTestId("fai-ocr-read").click();
  const result = page.getByTestId("fai-ocr-result");
  await expect(result).toBeVisible({ timeout: 120_000 });
  await expect(result).toContainText("4.000 ±.005");
  await expect(result).not.toContainText("2.200");

  // Asked for, the angled reads find it, once.
  await page.getByTestId("fai-ocr-angled").check();
  await page.getByTestId("fai-ocr-read").click();
  // The first read's list goes while the second runs; the status names each turn.
  await expect(page.getByText(/turned \d+° (anti)?clockwise/)).toBeVisible({ timeout: 60_000 });
  await expect(result).toBeVisible({ timeout: 240_000 });
  await expect(result.getByRole("checkbox", { name: /^Add 2\.200 ±\.005/ })).toHaveCount(1);
  await page.getByTestId("fai-ocr-add").click();
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();

  const sheetUrl = page.url().replace(/^https?:\/\/[^/]+\/app\//, "/api/orgs/");
  const sheet = (await (await page.request.get(sheetUrl)).json()) as {
    rows: { requirement: string; entry: { at?: { page: number; x: number; y: number } } }[];
  };
  const row = sheet.rows.find((r) => r.requirement === "2.200 ±.005");
  // Spotted at the text's lower left end, about (517, 376) in PDF points (shared/fai-ocr.test.ts).
  expect(row?.entry.at?.page).toBe(0);
  expect(row?.entry.at?.x).toBeGreaterThan(500);
  expect(row?.entry.at?.x).toBeLessThan(535);
  expect(row?.entry.at?.y).toBeGreaterThan(355);
  expect(row?.entry.at?.y).toBeLessThan(395);
});

const ZONED_SCAN = readFileSync(new URL("../fixtures/pdf/zoned-drawing-scan.pdf", import.meta.url));

test("a scanned drawing's zoned border is read too, and each row's Zone filled from it", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signUpWithShop(page, { tag: "faiocrzone", shop: "E2E Scan Zone Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("RFQ - scanned zoned print");
  await field(newRfq, "Paste the RFQ email").fill(EMAIL);
  await field(newRfq, "Drawings and attachments").setInputFiles([
    { name: "BRK-2201-scan.pdf", mimeType: "application/pdf", buffer: ZONED_SCAN },
  ]);
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await page.getByTestId("fai-scan-link").click();
  await page.waitForURL(/\/first-article$/);
  await page.getByTestId("fai-ocr-read").click();
  const result = page.getByTestId("fai-ocr-result");
  await expect(result).toBeVisible({ timeout: 120_000 });
  // The same zones the Chromium original's text layer gives (drawing-zones.test.ts).
  const rowOf = (req: RegExp) => result.getByRole("row").filter({ hasText: req });
  await expect(rowOf(/4\.000 ±\.005/)).toContainText("zone D7");
  await expect(rowOf(/1\/4-20 UNC-2B/)).toContainText("zone C4");
  await page.getByTestId("fai-ocr-add").click();
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();

  const sheetUrl = page.url().replace(/^https?:\/\/[^/]+\/app\//, "/api/orgs/");
  const sheet = (await (await page.request.get(sheetUrl)).json()) as {
    rows: { requirement: string; entry: { location?: string } }[];
  };
  const loc = (start: string) =>
    sheet.rows.filter((r) => r.requirement.startsWith(start)).map((r) => r.entry.location);
  expect(loc("4.000")).toEqual(["D7"]);
  expect(loc("1/4-20")).toEqual(["C4"]);
  expect(loc("2X")).toEqual(["B3", "B3"]);
});

const SCAN_SKEW = readFileSync(
  new URL("../fixtures/pdf/bracket-drawing-scan-skew.pdf", import.meta.url),
);

test("a scan fed in crooked is straightened before it is read, and its rows still come", async ({
  page,
}) => {
  test.setTimeout(180_000);
  await signUpWithShop(page, { tag: "faiocrskew", shop: "E2E Scan Skew Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("RFQ - bracket print scanned crooked");
  await field(newRfq, "Paste the RFQ email").fill(EMAIL);
  await field(newRfq, "Drawings and attachments").setInputFiles([
    { name: "BRK-2001-scan-skew.pdf", mimeType: "application/pdf", buffer: SCAN_SKEW },
  ]);
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await page.getByTestId("fai-scan-link").click();
  await page.waitForURL(/\/first-article$/);
  await page.getByTestId("fai-ocr-read").click();
  const result = page.getByTestId("fai-ocr-result");
  await expect(result).toBeVisible({ timeout: 120_000 });
  // Turned 4°: read as scanned, the material note and the hole callouts were lost
  // (shared/scan-skew.test.ts); straightened, they come back, and the vertical dimension too.
  await expect(result).toContainText("4.000 ±.005");
  await expect(result).toContainText("MATERIAL: 6061-T6 ALUMINUM");
  await expect(result).toContainText("Ø.201 +.003/-.000");
  await expect(result).toContainText("1/4-20 UNC-2B");
  await expect(result.getByRole("checkbox", { name: /^Add 2\.200 ±\.005/ })).toHaveCount(1);

  // Spotted on the crooked sheet as scanned: the material note, at about (517, 92) on the 0.4°
  // scan, sits about (533, 102) here, turned 4.4° anticlockwise about the sheet's middle.
  await page.getByTestId("fai-ocr-add").click();
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  const sheetUrl = page.url().replace(/^https?:\/\/[^/]+\/app\//, "/api/orgs/");
  const sheet = (await (await page.request.get(sheetUrl)).json()) as {
    rows: { requirement: string; entry: { at?: { page: number; x: number; y: number } } }[];
  };
  const material = sheet.rows.find((r) => r.requirement.startsWith("MATERIAL"));
  expect(material?.entry.at?.page).toBe(0);
  expect(Math.abs((material?.entry.at?.x ?? 0) - 533)).toBeLessThan(15);
  expect(Math.abs((material?.entry.at?.y ?? 0) - 102)).toBeLessThan(15);
});
