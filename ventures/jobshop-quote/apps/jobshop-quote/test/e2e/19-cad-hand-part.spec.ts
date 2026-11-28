// A part entered by hand gets its CAD file's measurements: the STEP is uploaded on the RFQ page
// after the part was typed in (the hosted app's main path while AI reading is off), linked by the
// part number in its file name, and the quote line's blank comes from it. The STEP is written by
// packages/cad-features' own test writer and measured for real by the offline server.
import { expect, test } from "@playwright/test";
import { plate, StepWriter } from "../../../../packages/cad-features/test/helpers/step-writer";
import { addBasicRateCard, card, field, signUpWithShop } from "./helpers";

function bracketStep(): Buffer {
  const w = new StepWriter();
  return Buffer.from(w.file([plate(w, { w: 4, h: 3, t: 0.5, zHoles: [] })], "in"));
}

test("a hand-entered part picks up a STEP uploaded afterwards, and the quote gets its blank", async ({
  page,
}) => {
  await signUpWithShop(page, { tag: "cadhand", shop: "E2E Hand CAD Shop" });
  await addBasicRateCard(page);

  await page.getByRole("link", { name: "RFQs" }).click();
  const newRfq = card(page, "New RFQ");
  await field(newRfq, "Subject").fill("Phone RFQ - bracket");
  await field(newRfq, "Paste the RFQ email").fill("Customer called: bracket, drawing to follow.");
  await newRfq.getByRole("button", { name: "Create and extract" }).click();
  await page.waitForURL(/\/rfqs\/[^/]+$/);

  // Remove whatever the reader made of the one-line note, then enter the part by hand.
  // The offline extractor makes one empty part of the note (test/e2e helpers' fake LLM).
  await expect(page.getByText("AI-extracted")).toHaveCount(1);
  const remove = page.getByRole("button", { name: "Remove" });
  while ((await remove.count()) > 0) {
    const n = await remove.count();
    await remove.first().click();
    await expect(remove).toHaveCount(n - 1);
  }
  await page.getByRole("button", { name: "Add part by hand" }).click();
  // The card's heading follows the part number as it is typed, so fill quantities first.
  const part = card(page, /^New part/);
  await field(part, "Quantities").fill("25");
  await field(part, "Rate-card material").selectOption({ label: "Aluminum 6061-T6 plate" });
  await field(part, "Part number").fill("BRK-1001");
  const saved = page.waitForResponse(
    (r) => r.request().method() === "PATCH" && /\/parts\//.test(r.url()) && r.ok(),
  );
  await card(page, /^BRK-1001/)
    .getByRole("button", { name: "Save" })
    .first()
    .click();
  await saved;
  const bracket = card(page, /^BRK-1001/);
  await expect(bracket).toBeVisible();
  // Two parts would need the name to match; this RFQ has one, and no CAD file yet.
  await expect(page.getByRole("heading", { level: 2, name: /needs review|confirmed/ })).toHaveCount(
    1,
  );

  // The model arrives later: upload it on the RFQ page.
  const source = card(page, "Source");
  await field(source, "Add drawings or CAD files").setInputFiles({
    name: "BRK-1001-revB.step",
    mimeType: "application/step",
    buffer: bracketStep(),
  });
  await source.getByRole("button", { name: "Upload" }).click();
  await expect(source.getByRole("link", { name: "BRK-1001-revB.step" })).toBeVisible();

  // Linked by the part number in the file name; the picker shows it.
  const picker = field(bracket, "CAD file");
  await expect(picker.locator("option:checked")).toHaveText("BRK-1001-revB.step");
  await bracket.scrollIntoViewIfNeeded();
  await bracket.screenshot({ path: "test-results/cad-hand-part.png" });

  await bracket.getByRole("button", { name: "Confirm" }).click();
  await expect(card(page, /^BRK-1001/).getByText("confirmed", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Quote 1 confirmed part" }).click();
  await page.waitForURL(/\/quotes\/[^/]+$/);
  const line = card(page, /^BRK-1001/);
  await expect(field(line, "Blank")).toHaveValue("rect");
  await expect(field(line, "Length in")).toHaveValue("4.25");
  await expect(field(line, "Width in")).toHaveValue("3.25");
});
