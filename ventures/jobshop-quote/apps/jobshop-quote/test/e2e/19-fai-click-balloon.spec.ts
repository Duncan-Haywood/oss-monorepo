// First article: a characteristic drawn as lines (no text to find) gets its balloon from a click on
// the drawing, rendered in the browser by pdf.js (client/components/drawing-picker.tsx). The click is
// saved as a point in the page's PDF space and the ballooned drawing draws the balloon there.
import { expect, test } from "@playwright/test";
import { drawingPdf } from "../fixtures/drawing-pdf";
import { card, field, signUpWithShop } from "./helpers";

const EMAIL = `From: Dana Ortiz <dana.ortiz@example-robotics.test>
Company: Example Robotics LLC

Please quote the attached drawing.

Part number: BRK-1001 Rev B
Qty: 25`;

test("a row not in the drawing's text is ballooned where the inspector clicks", async ({
  page,
  baseURL,
}) => {
  await signUpWithShop(page, { tag: "faiclick", shop: "E2E Balloon Shop" });
  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("RFQ - bracket for first article");
  await field(newRfq, "Paste the RFQ email").fill(EMAIL);
  await field(newRfq, "Drawings and attachments").setInputFiles([
    {
      name: "BRK-1001.pdf",
      mimeType: "application/pdf",
      buffer: drawingPdf({
        titleBlock: ["DWG NO: BRK-1001 REV B", "MATERIAL: 6061-T6 ALUMINUM"],
        notes: ["1. BREAK ALL SHARP EDGES .010 MAX", "2. HOLE Ø.250 +.002/-.000"],
        zones: true,
      }),
    },
  ]);
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);
  await page.getByRole("link", { name: "Inspect first article" }).click();
  await page.waitForURL(/\/first-article$/);

  // The inspector adds the part's outline profile, which the drawing draws as lines only.
  const add = card(page, "Add a characteristic the list missed");
  await field(add, "Requirement, as on the drawing").fill("PROFILE .005 ALL AROUND");
  await field(add, "Checked as").selectOption("accept/reject");
  await add.getByRole("button", { name: "Add row" }).click();
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();
  const notFound = page.locator('[data-testid^="fai-notfound-"]');
  await expect(notFound).toHaveCount(1);
  const no = ((await notFound.getAttribute("data-testid")) ?? "").replace("fai-notfound-", "");

  // Open the drawing and click the outline's top right corner: (420, 450) on the 792 x 612 page.
  await page.getByTestId(`fai-place-${no}`).click();
  const canvas = page.getByTestId("fai-picker-canvas");
  await expect(page.getByText("Loading the drawing…")).toHaveCount(0);
  const box = await canvas.boundingBox();
  if (!box) throw new Error("no canvas");
  expect(box.width / box.height).toBeCloseTo(792 / 612, 2);
  await canvas.click({
    position: { x: (420 / 792) * box.width, y: ((612 - 450) / 612) * box.height },
  });
  await expect(page.getByTestId("fai-picker")).toHaveCount(0);
  await expect(page.getByTestId(`fai-clicked-${no}`)).toContainText("where you clicked (sheet 1)");
  await page.getByRole("button", { name: "Save results" }).click();
  await expect(page.getByRole("button", { name: "Saved" })).toBeVisible();

  // The saved point is the corner, and the ballooned drawing draws the balloon there.
  const sheetUrl = page.url().replace(/^https?:\/\/[^/]+\/app\//, "/api/orgs/");
  const sheet = (await (await page.request.get(sheetUrl)).json()) as {
    rows: { no: string; entry: { at?: { page: number; x: number; y: number } } }[];
    byClick: string[];
  };
  const at = sheet.rows.find((r) => r.no === no)?.entry.at;
  expect(at?.page).toBe(0);
  expect(Math.abs((at?.x ?? 0) - 420)).toBeLessThan(2);
  expect(Math.abs((at?.y ?? 0) - 450)).toBeLessThan(2);
  expect(sheet.byClick).toEqual([no]);
  const pdf = await page.request.get(
    (await page.getByTestId("fai-ballooned").getAttribute("href")) ?? "",
    { headers: { Origin: baseURL ?? "" } },
  );
  expect(pdf.ok()).toBe(true);
  expect(pdf.headers()["x-balloons-by-click"]).toBe(no);

  // Reopening shows the balloon's marker; it can be removed again.
  await page.getByTestId(`fai-place-${no}`).click();
  await expect(page.getByTestId("fai-picker")).toContainText(`Click where balloon ${no} goes`);
  await page.getByRole("button", { name: "Remove the clicked spot" }).click();
  await expect(page.getByTestId(`fai-clicked-${no}`)).toHaveCount(0);
});
