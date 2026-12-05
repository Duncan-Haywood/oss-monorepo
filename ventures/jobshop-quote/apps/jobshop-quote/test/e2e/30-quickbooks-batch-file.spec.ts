// The quote log's "Won quotes into QuickBooks, in one file" card, in the browser: which won quotes
// it ticks, the one it refuses with a reason, the real downloaded CSV and IIF files, the "In a
// QuickBooks ... file" note a download leaves, and both ways back ("not imported" on the log, "Mark
// as not imported" on the quote page). The worker side (file contents, caps, the record) is
// test/worker/quickbooks-batch.test.ts; this spec checks what the bookkeeper sees and downloads.
import { readFileSync } from "node:fs";
import { expect, type Page, test } from "@playwright/test";
import type { InvoiceBatchDto, QuoteDetailDto, RateCardDto } from "../../src/shared/api";
import { addBasicRateCard, api, card, field, signUpWithShop } from "./helpers";

const CARD = "Won quotes into QuickBooks, in one file";

/** Clicks a download button and returns the saved file's name and text. */
async function download(page: Page, button: ReturnType<Page["getByRole"]>) {
  const [file] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const path = await file.path();
  return { name: file.suggestedFilename(), text: readFileSync(path, "utf8") };
}

test("won quotes go into one QuickBooks file, are marked, and can be unmarked", async ({
  page,
  baseURL,
}) => {
  const { orgId, orgPath } = await signUpWithShop(page, {
    tag: "qb-batch",
    shop: "E2E QuickBooks Batch",
  });
  await addBasicRateCard(page);
  const base = baseURL ?? "";
  const call = <T>(method: string, path: string, data?: unknown) =>
    api<T>(page.request, base, method, `/api/orgs/${orgId}${path}`, data);
  const rc = await call<RateCardDto>("GET", "/rate-card");

  // Three won quotes: two with one quantity (ready), one quoted at two quantities with none
  // accepted online (not ready: the card says so and will not tick it).
  const wonQuote = async (customerCompany: string, part: string, quantities: number[]) => {
    const q = await call<QuoteDetailDto>("POST", "/quotes", {
      customerCompany,
      customerContact: "Pat Buyer",
    });
    await call("POST", `/quotes/${q.id}/lines`, {
      partNumber: part,
      revision: "A",
      inputs: {
        quantities,
        material: {
          materialId: rc.materials[0]?.id as string,
          blank: { shape: "weight", weightLb: 2 },
          partsPerStock: null,
        },
        operations: [
          {
            machineId: rc.machines[0]?.id as string,
            label: "OP10",
            setupMinutes: 60,
            cycleMinutesPerPart: 12,
          },
        ],
      },
    });
    await call("POST", `/quotes/${q.id}/send`);
    await call("POST", `/quotes/${q.id}/outcome`, { outcome: "won", poNumber: `PO-${part}` });
    return q.id;
  };
  const alphaId = await wonQuote("Alpha Fixtures Inc", "QB-A1", [10]);
  const betaId = await wonQuote("Beta Hydraulics LLC", "QB-B1", [5]);
  const gammaId = await wonQuote("Gamma Pumps Co", "QB-C1", [10, 50]);

  const batch = await call<InvoiceBatchDto>("GET", "/quotes/invoice-batch");
  const item = (id: string) => {
    const i = batch.items.find((x) => x.quoteId === id);
    if (!i) throw new Error(`quote ${id} missing from the batch list`);
    return i;
  };
  const alpha = item(alphaId);
  const beta = item(betaId);
  const gamma = item(gammaId);
  expect(alpha.problem).toBeNull();
  expect(beta.problem).toBeNull();
  expect(gamma.problem).not.toBeNull();

  await page.goto(orgPath);
  const batchCard = card(page, CARD);
  await expect(batchCard).toBeVisible();
  const box = (i: { label: string }) => batchCard.getByLabel(`Invoice ${i.label}`, { exact: true });

  // Ready quotes start ticked; the several-quantities one is disabled with its reason shown.
  await expect(box(alpha)).toBeChecked();
  await expect(box(beta)).toBeChecked();
  await expect(box(gamma)).toBeDisabled();
  await expect(box(gamma)).not.toBeChecked();
  await expect(batchCard.getByText(gamma.problem as string)).toBeVisible();
  await expect(batchCard.getByText(/^2 invoices, 2 lines, /)).toBeVisible();

  // Untick Beta: the file carries Alpha alone.
  await box(beta).uncheck();
  await expect(batchCard.getByText(/^1 invoice, 1 line, /)).toBeVisible();
  const csv = await download(
    page,
    batchCard.getByRole("button", { name: "Download for QuickBooks Online (.csv)" }),
  );
  expect(csv.name).toMatch(/\.csv$/);
  expect(csv.text).toContain(alpha.docNumber);
  expect(csv.text).toContain("Alpha Fixtures Inc");
  expect(csv.text).not.toContain(beta.docNumber);
  expect(csv.text).not.toContain("Gamma Pumps Co");

  // The download is remembered: Alpha starts unticked with a note, Beta is ticked again.
  await expect(box(alpha)).not.toBeChecked();
  await expect(batchCard.getByText(/In a QuickBooks Online file \d{4}-\d{2}-\d{2}/)).toBeVisible();
  await expect(box(beta)).toBeChecked();
  await expect(batchCard.getByText(/^1 invoice, 1 line, /)).toBeVisible();

  // "not imported" on the log forgets the record and ticks Alpha again.
  await batchCard
    .getByRole("button", { name: `Invoice ${alpha.docNumber} was not imported` })
    .click();
  await expect(box(alpha)).toBeChecked();
  await expect(batchCard.getByText(/In a QuickBooks Online file/)).toHaveCount(0);
  await expect(batchCard.getByText(/^2 invoices, 2 lines, /)).toBeVisible();

  // The Desktop file, with the shop's own item and income account names, carries both.
  await batchCard.getByText("QuickBooks Desktop (.iif)", { exact: true }).click();
  await field(batchCard, "Item").fill("CNC parts");
  await field(batchCard, "Income account").fill("Machining income");
  const iif = await download(
    page,
    batchCard.getByRole("button", { name: "Download for QuickBooks Desktop (.iif)" }),
  );
  expect(iif.name).toMatch(/\.iif$/);
  const trns = iif.text.split(/\r?\n/).filter((l) => l.startsWith("TRNS\t"));
  expect(trns).toHaveLength(2);
  expect(iif.text).toContain("Alpha Fixtures Inc");
  expect(iif.text).toContain("Beta Hydraulics LLC");
  expect(iif.text).toContain("CNC parts");
  expect(iif.text).toContain("Machining income");
  expect(iif.text).not.toContain("Gamma Pumps Co");
  await expect(box(alpha)).not.toBeChecked();
  await expect(box(beta)).not.toBeChecked();
  await expect(batchCard.getByText(/In a QuickBooks Desktop file/)).toHaveCount(2);
  // Nothing left ticked, so neither download can be pressed.
  await expect(batchCard.getByText(/^0 invoices, 0 lines, /)).toBeVisible();
  await expect(
    batchCard.getByRole("button", { name: "Download for QuickBooks Desktop (.iif)" }),
  ).toBeDisabled();

  // The quote page says it was downloaded, and "Mark as not imported" there sends it back.
  await page.goto(`${orgPath}/quotes/${betaId}`);
  const note = page.getByRole("status").filter({ hasText: "Already downloaded as invoice" });
  await expect(note).toContainText(beta.docNumber);
  await expect(note).toContainText("QuickBooks Desktop file");
  await note.getByRole("button", { name: "Mark as not imported" }).click();
  await expect(page.getByText("Already downloaded as invoice")).toHaveCount(0);

  await page.goto(orgPath);
  await expect(box(beta)).toBeChecked();
  await expect(box(alpha)).not.toBeChecked();
});
