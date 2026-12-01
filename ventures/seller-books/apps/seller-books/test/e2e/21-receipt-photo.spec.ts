// A receipt photo read into the Add-a-lot form in the browser: the OCR engine loads from the app's own
// /ocr/ files, the total, date and store fill the form with the lines they came from, and the photo is kept
// with the new lot as its receipt. The photo is made up (scripts/make-receipt-fixture.mjs).
import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { nav, signUpWithShop } from "./helpers";

const PHOTO = readFileSync(new URL("../fixtures/receipt-photo-thrift.jpg", import.meta.url));

test("a reseller fills a lot from a receipt photo and keeps the photo", async ({ page }) => {
  test.setTimeout(120_000);
  const external: string[] = [];
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (!["localhost", "127.0.0.1"].includes(u.hostname) && u.protocol.startsWith("http"))
      external.push(r.url());
  });
  await signUpWithShop(page, { tag: "receipt-photo", shop: "Hilltop Finds" });
  await nav(page, "Inventory");
  const lotForm = page.locator("form").filter({ hasText: "Add a lot" });
  await lotForm
    .getByLabel(/Fill from a receipt photo/)
    .setInputFiles({ name: "thrift.jpg", mimeType: "image/jpeg", buffer: PHOTO });

  await expect(lotForm.getByPlaceholder(/Total cost/)).toHaveValue("21.41", { timeout: 90_000 });
  await expect(lotForm.locator('input[type="date"]')).toHaveValue("2026-11-28");
  await expect(lotForm.getByPlaceholder("Where (optional)")).toHaveValue("HILLTOP THRIFT SHOP");
  await expect(lotForm.getByPlaceholder("Lot name")).toHaveValue("HILLTOP THRIFT SHOP 2026-11-28");
  await expect(lotForm).toContainText("$21.41");
  await expect(lotForm.getByLabel(/Keep it with the lot as its receipt/)).toBeChecked();

  await lotForm.locator("textarea").fill("Mens shirt\nMens shirt\nHousewares");
  await lotForm.getByRole("button", { name: /add lot/i }).click();
  const lotRow = page.getByRole("row", { name: /HILLTOP THRIFT SHOP 2026-11-28/ }).first();
  await expect(lotRow.getByRole("button", { name: "1 receipt" })).toBeVisible();
  // Read on the device: nothing left localhost to read the photo.
  expect(external).toEqual([]);
});

test("opening the photo picker starts loading the OCR engine before a photo is chosen", async ({
  page,
}) => {
  test.setTimeout(120_000);
  // The engine and model are most of the first read's wait (2.4 s of 2.8 s at 20 Mbit/s, perf 2026-12-01),
  // so they load while the seller picks or takes the photo.
  const ocrFiles: string[] = [];
  page.on("request", (r) => {
    const p = new URL(r.url()).pathname;
    if (p.includes("/ocr/")) ocrFiles.push(p);
  });
  await signUpWithShop(page, { tag: "receipt-warm", shop: "Early Finds" });
  await nav(page, "Inventory");
  const lotForm = page.locator("form").filter({ hasText: "Add a lot" });
  expect(ocrFiles).toEqual([]); // nothing loads for a seller who never opens the picker
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    lotForm.getByText("Fill from a receipt photo").click(),
  ]);
  // Under a versioned directory (vite.config.ts, OCR_DIR): /ocr/tesseract-<v>-eng-<v>/...
  const engineWorker = /\/ocr\/[^/]+\/worker\.min\.js$/;
  await expect.poll(() => ocrFiles.some((p) => engineWorker.test(p))).toBe(true);
  await expect.poll(() => ocrFiles.some((p) => /\/ocr\/[^/]+\/core\//.test(p))).toBe(true);
  await chooser.setFiles({ name: "thrift.jpg", mimeType: "image/jpeg", buffer: PHOTO });
  await expect(lotForm.getByPlaceholder(/Total cost/)).toHaveValue("21.41", { timeout: 90_000 });
  // One engine: the read reused the one the picker started.
  expect(ocrFiles.filter((p) => engineWorker.test(p))).toHaveLength(1);
});
