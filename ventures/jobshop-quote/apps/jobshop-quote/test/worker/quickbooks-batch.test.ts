// Several won quotes in one QuickBooks import file (services/quickbooks-batch.ts,
// docs/QUICKBOOKS.md "Several won quotes in one file"): the list says which won quotes are ready,
// and the Online CSV and Desktop IIF carry one invoice per chosen quote, each exactly as the
// single-quote file would plan it. Refused: a quote needing a pick, one already sent through the
// connection, one not won, another shop's, the same quote twice, a customer name Desktop would cut.
// Each download is remembered per quote (services/quickbooks-exports.ts), never refused.
import type { InvoiceBatchDto, QuoteDetailDto, QuoteQuickBooksDto } from "@shared/api";
import type { CostInputs } from "@shared/costing";
import { describe, expect, it } from "vitest";
import { addMember, api, BASE, json, seedRateCard, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

async function quoteWith(
  t: Tenant,
  customerCompany: string,
  lines: { partNumber: string; inputs: Partial<CostInputs> }[],
) {
  const q = await json<QuoteDetailDto>(
    api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany } }),
    201,
  );
  for (const l of lines) {
    await json(
      api(t.path(`/quotes/${q.id}/lines`), {
        method: "POST",
        as: t.userId,
        json: { partNumber: l.partNumber, revision: "B", description: "Bracket", inputs: l.inputs },
      }),
      201,
    );
  }
  await json(api(t.path(`/quotes/${q.id}/send`), { method: "POST", as: t.userId }));
  return json<QuoteDetailDto>(api(t.path(`/quotes/${q.id}`), { as: t.userId }));
}

const win = (t: Tenant, id: string, poNumber = "PO-7781") =>
  json(
    api(t.path(`/quotes/${id}/outcome`), {
      method: "POST",
      as: t.userId,
      json: { outcome: "won", poNumber },
    }),
  );

async function setup() {
  const t = await setupTenant();
  const r = await seedRateCard(t);
  const one = (quantities: number[]): Partial<CostInputs> => ({
    quantities,
    material: { materialId: r.al, blank: { shape: "weight", weightLb: 1 }, partsPerStock: null },
    operations: [{ machineId: r.mill, label: "OP10", setupMinutes: 30, cycleMinutesPerPart: 2 }],
  });
  return { t, one };
}

const list = (t: Tenant, as = t.userId) =>
  json<InvoiceBatchDto>(api(t.path("/quotes/invoice-batch"), { as }));
const batch = (t: Tenant, kind: "csv" | "iif", body: unknown, as = t.userId) =>
  api(t.path(`/quotes/quickbooks-batch.${kind}`), { method: "POST", as, json: body });

/** Two ready won quotes, one won quote that needs a pick, and one sent (open) quote. */
async function shop() {
  const { t, one } = await setup();
  const a = await quoteWith(t, "Example Robotics LLC", [
    { partNumber: "BRK-1001", inputs: one([50]) },
    { partNumber: "SPC-220", inputs: one([25]) },
  ]);
  const b = await quoteWith(t, "Northwind Fab", [{ partNumber: "PLT-9", inputs: one([10]) }]);
  const picky = await quoteWith(t, "Contoso Aero", [
    { partNumber: "CA-1", inputs: one([10, 100]) },
  ]);
  const open = await quoteWith(t, "Fabrikam", [{ partNumber: "FB-1", inputs: one([5]) }]);
  await win(t, a.id);
  await win(t, b.id, "88");
  await win(t, picky.id);
  return { t, one, a, b, picky, open };
}

const total = (q: QuoteDetailDto) =>
  q.lines.reduce((s, l) => s + (l.breaks?.[0]?.totalCents ?? 0), 0);

describe("won quotes for one QuickBooks file", () => {
  it("lists the won quotes, ready or with the reason not, for any member", async () => {
    const { t, a, b, picky } = await shop();
    const viewer = await addMember(t.orgId, "viewer");
    const d = await list(t, viewer);
    expect(d.maxInvoices).toBe(100);
    expect(d.maxRows).toBe(1000);
    expect(d.defaultDueDays).toBe(30);
    // Won quotes only (the open Fabrikam quote is not listed).
    expect(d.items.map((i) => i.customerCompany).sort()).toEqual([
      "Contoso Aero",
      "Example Robotics LLC",
      "Northwind Fab",
    ]);
    const by = new Map(d.items.map((i) => [i.quoteId, i]));
    expect(by.get(a.id)).toMatchObject({
      docNumber: `Q${a.quoteNumber}`,
      label: `Q-${a.quoteNumber}`,
      totalCents: total(a),
      lineCount: 2,
      problem: null,
      inQuickBooks: null,
      inFile: null,
      poNumber: "PO-7781",
    });
    expect(by.get(b.id)?.problem).toBeNull();
    expect(by.get(picky.id)?.totalCents).toBeNull();
    expect(by.get(picky.id)?.problem).toContain("Pick the quantity ordered for CA-1");
  });

  it("writes one Online CSV with an invoice per quote, in the order chosen", async () => {
    const { t, a, b } = await shop();
    const viewer = await addMember(t.orgId, "viewer");
    const res = await batch(t, "csv", { quoteIds: [b.id, a.id], dueDays: 15 }, viewer);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(res.headers.get("Content-Disposition")).toMatch(
      /invoices-2-\d{4}-\d{2}-\d{2}-quickbooks\.csv/,
    );
    const rows = (await res.text())
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(rows[0]).toBe(
      "Invoice No,Customer,Invoice Date,Due Date,Product/Service,Description,Qty,Rate,Amount,Message on invoice",
    );
    const dollars = (c: number) => (c / 100).toFixed(2);
    const cells = rows.slice(1).map((r) => r.split(","));
    expect(cells.map((c) => [c[0], c[1], c.at(-4), c.at(-2)])).toEqual([
      [`Q${b.quoteNumber}`, "Northwind Fab", "10", dollars(total(b))],
      [
        `Q${a.quoteNumber}`,
        "Example Robotics LLC",
        "50",
        dollars(a.lines[0]?.breaks?.[0]?.totalCents ?? 0),
      ],
      [
        `Q${a.quoteNumber}`,
        "Example Robotics LLC",
        "25",
        dollars(a.lines[1]?.breaks?.[0]?.totalCents ?? 0),
      ],
    ]);
    expect(rows[1]?.endsWith(`,Your PO 88. Per our quote Q-${b.quoteNumber}.`)).toBe(true);
    expect(rows[2]?.endsWith(`,Your PO PO-7781. Per our quote Q-${a.quoteNumber}.`)).toBe(true);
  });

  it("writes one Desktop IIF with a balanced block per quote, in the shop's item and account", async () => {
    const { t, a, b } = await shop();
    await json(
      api(t.path(`/quotes/${a.id}/customer-address`), {
        method: "PUT",
        as: t.userId,
        json: { billTo: "12 Mill Road\nSpringfield, OH 45501", shipTo: "" },
      }),
    );
    const res = await batch(t, "iif", {
      quoteIds: [a.id, b.id],
      dueDays: 30,
      itemName: "Parts",
      incomeAccount: "Sales:Machining",
      terms: "Net 30",
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Disposition")).toMatch(/invoices-2-.*-quickbooks-desktop\.iif/);
    const rows = (await res.text())
      .trimEnd()
      .split("\r\n")
      .map((r) => r.split("\t"));
    expect(rows.map((r) => r[0])).toEqual([
      "!TRNS",
      "!SPL",
      "!ENDTRNS",
      "TRNS",
      "SPL",
      "SPL",
      "ENDTRNS",
      "TRNS",
      "SPL",
      "ENDTRNS",
    ]);
    const dollars = (c: number) => (c / 100).toFixed(2);
    expect([rows[3]?.[5], rows[3]?.[6], rows[3]?.[7]]).toEqual([
      "Example Robotics LLC",
      dollars(total(a)),
      `Q${a.quoteNumber}`,
    ]);
    expect([rows[7]?.[5], rows[7]?.[6], rows[7]?.[7]]).toEqual([
      "Northwind Fab",
      dollars(total(b)),
      `Q${b.quoteNumber}`,
    ]);
    expect([rows[8]?.[4], rows[8]?.[12]]).toEqual(["Sales:Machining", "Parts"]);
    // One set of terms for the file, on every invoice's TRNS row.
    expect([rows[3]?.[12], rows[7]?.[12]]).toEqual(["Net 30", "Net 30"]);
    // Each invoice carries its own customer's saved bill-to; Northwind has none, so blanks.
    expect(rows[3]?.slice(13)).toEqual([
      "Example Robotics LLC",
      "12 Mill Road",
      "Springfield, OH 45501",
      "",
      "",
    ]);
    expect(rows[7]?.slice(13)).toEqual(["", "", "", "", ""]);
  });

  it("refuses a quote that is not ready, naming it, and writes nothing", async () => {
    const { t, a, picky, open } = await shop();
    const res = await batch(t, "csv", { quoteIds: [a.id, picky.id, open.id], dueDays: 30 });
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(text).toContain(`Q-${picky.quoteNumber}: Pick the quantity ordered for CA-1`);
    expect(text).toContain(`Q-${open.quoteNumber}: not won`);
    expect(text).not.toContain(`Q-${a.quoteNumber}:`);
    expect((await batch(t, "csv", { quoteIds: [a.id, a.id], dueDays: 30 })).status).toBe(400);
    expect((await batch(t, "csv", { quoteIds: [], dueDays: 30 })).status).toBe(400);
    expect((await batch(t, "csv", { quoteIds: [a.id], dueDays: 400 })).status).toBe(400);
  });

  it("refuses a customer name QuickBooks Desktop would cut, naming the quote", async () => {
    const { t, one, a } = await shop();
    const long = await quoteWith(t, "Very Long Precision Aerospace Components Incorporated", [
      { partNumber: "LG-1", inputs: one([5]) },
    ]);
    await win(t, long.id);
    const res = await batch(t, "iif", { quoteIds: [a.id, long.id], dueDays: 30 });
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(text).toContain(`at most 41 characters for a customer name: Q-${long.quoteNumber}.`);
    // Online's import takes the long name.
    expect((await batch(t, "csv", { quoteIds: [a.id, long.id], dueDays: 30 })).status).toBe(200);
  });

  it("flags and refuses a quote already sent through the QuickBooks connection", async () => {
    const { t, a, b } = await shop();
    const { url } = await json<{ url: string }>(
      api(t.path("/quickbooks/connect"), { method: "POST", as: t.userId }),
    );
    expect((await api(url.replace(BASE, ""), { as: t.userId, redirect: "manual" })).status).toBe(
      302,
    );
    await json(
      api(t.path(`/quotes/${a.id}/quickbooks`), {
        method: "POST",
        as: t.userId,
        json: { choices: [] },
      }),
    );
    const item = (await list(t)).items.find((i) => i.quoteId === a.id);
    expect(item?.inQuickBooks).toBe(`Q${a.quoteNumber}`);
    expect(item?.problem).toBe(`already sent to QuickBooks as invoice Q${a.quoteNumber}`);
    const res = await batch(t, "csv", { quoteIds: [a.id, b.id], dueDays: 30 });
    expect(res.status).toBe(400);
    expect(await res.text()).toContain("already sent to QuickBooks");
    expect((await batch(t, "csv", { quoteIds: [b.id], dueDays: 30 })).status).toBe(200);
  });

  it("is per shop", async () => {
    const { a } = await shop();
    const other = await setupTenant();
    expect((await list(other)).items).toEqual([]);
    const res = await batch(other, "csv", { quoteIds: [a.id], dueDays: 30 });
    expect(res.status).toBe(400);
    const text = await res.text();
    expect(text).toContain("a chosen quote is not in this shop");
    expect(text).not.toContain("Example Robotics");
  });

  it("remembers which quotes went into a file, newest download winning, without refusing them", async () => {
    const { t, a, b, picky } = await shop();
    const viewer = await addMember(t.orgId, "viewer");
    expect((await batch(t, "csv", { quoteIds: [a.id], dueDays: 30 }, viewer)).status).toBe(200);
    let by = new Map((await list(t)).items.map((i) => [i.quoteId, i]));
    expect(by.get(a.id)?.inFile).toMatchObject({
      format: "csv",
      docNumber: `Q${a.quoteNumber}`,
      totalCents: total(a),
    });
    expect(by.get(a.id)?.inFile?.exportedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    // Still ready: a download is not proof of an import.
    expect(by.get(a.id)?.problem).toBeNull();
    expect(by.get(b.id)?.inFile).toBeNull();
    expect(by.get(picky.id)?.inFile).toBeNull();

    // Desktop, both quotes: the newer download replaces a's record.
    expect((await batch(t, "iif", { quoteIds: [a.id, b.id], dueDays: 30 })).status).toBe(200);
    by = new Map((await list(t)).items.map((i) => [i.quoteId, i]));
    expect(by.get(a.id)?.inFile?.format).toBe("iif");
    expect(by.get(b.id)?.inFile).toMatchObject({ format: "iif", docNumber: `Q${b.quoteNumber}` });

    // The quote page shows the same record.
    const qb = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${b.id}/quickbooks`), { as: t.userId }),
    );
    expect(qb.inFile?.format).toBe("iif");
    expect(qb.inFile?.exportedByName).not.toBeNull();
  });

  it("records a single-quote file too, and nothing for a refused download", async () => {
    const { t, a, b, picky } = await shop();
    const one = await api(t.path(`/quotes/${b.id}/quickbooks.csv`), {
      method: "POST",
      as: t.userId,
      json: { choices: [], dueDays: 30 },
    });
    expect(one.status).toBe(200);
    expect((await batch(t, "csv", { quoteIds: [a.id, picky.id], dueDays: 30 })).status).toBe(400);
    const by = new Map((await list(t)).items.map((i) => [i.quoteId, i]));
    expect(by.get(b.id)?.inFile).toMatchObject({ format: "csv", totalCents: total(b) });
    expect(by.get(a.id)?.inFile).toBeNull();
    const qb = await json<QuoteQuickBooksDto>(
      api(t.path(`/quotes/${a.id}/quickbooks`), { as: t.userId }),
    );
    expect(qb.inFile).toBeNull();
  });

  it("forgets a file record on 'not imported', for this shop only", async () => {
    const { t, a, b } = await shop();
    const viewer = await addMember(t.orgId, "viewer");
    expect((await batch(t, "csv", { quoteIds: [a.id, b.id], dueDays: 30 })).status).toBe(200);
    const unmark = (tenant: Tenant, id: string, as = tenant.userId) =>
      api(tenant.path(`/quotes/${id}/quickbooks-file`), { method: "DELETE", as });

    // Another shop cannot clear it, or learn the quote exists.
    const other = await setupTenant();
    const res = await unmark(other, a.id);
    expect(res.status).toBe(404);
    expect(await res.text()).not.toContain("Example Robotics");

    // Any member can, like the download it undoes; the card's data comes back without the note.
    const qb = await json<QuoteQuickBooksDto>(unmark(t, a.id, viewer));
    expect(qb.inFile).toBeNull();
    let by = new Map((await list(t)).items.map((i) => [i.quoteId, i]));
    expect(by.get(a.id)?.inFile).toBeNull();
    expect(by.get(b.id)?.inFile).toMatchObject({ format: "csv" });

    // Again is harmless.
    expect((await unmark(t, a.id)).status).toBe(200);
    by = new Map((await list(t)).items.map((i) => [i.quoteId, i]));
    expect(by.get(b.id)?.inFile).not.toBeNull();
  });
});
