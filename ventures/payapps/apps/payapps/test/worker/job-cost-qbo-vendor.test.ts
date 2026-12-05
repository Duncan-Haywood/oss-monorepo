// QuickBooks vendor ids kept on imported costs and purchase orders (docs/QUICKBOOKS.md, "Job costs
// from QuickBooks", qbo-vendor-id): a later import of the same QuickBooks vendor takes the name
// saved here (renamed by hand or merged on the Subs and suppliers page), even after the vendor is
// renamed in QuickBooks; a vendor new to the import takes the company's spelling of the same
// company; another company's saved names are never read.

import { fakeCosts } from "@qbo-sync";
import type {
  JobCostDto,
  JobCostQboLinesDto,
  JobCostQboPoLinesDto,
  ProjectDetailDto,
  ProjectDto,
} from "@shared/api/types";
import { jobCostCommitments, jobCostEntries, qboConnections } from "@worker/db/schema";
import { fakeQuickBooks } from "@worker/ports/accounting";
import { and, eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { api, call, grantPlan, setupTenant, testDb } from "./helpers";

const window = { from: "2026-08-01", to: "2026-11-30" };

async function realmOf(orgId: string) {
  const row = await testDb()
    .select()
    .from(qboConnections)
    .where(eq(qboConnections.orgId, orgId))
    .get();
  return row?.realmId ?? "";
}

/** A Crew company with one job linked to a QuickBooks job. */
async function company() {
  const t = await setupTenant("owner");
  const as = t.userId;
  await grantPlan(t.orgId, "crew", "active");
  const p = await call<ProjectDto>(`/api/orgs/${t.orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Riverside Clinic",
      gcName: "Acme General",
      originalContractSumCents: 10_000_000,
    },
  });
  const base = `/api/orgs/${t.orgId}/projects/${p.id}`;
  const d = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Gear", originalCents: 10_000_000 }] },
  });
  const lineId = d.sovLines[0]?.id ?? "";
  const { url } = await call<{ url: string }>(`/api/orgs/${t.orgId}/quickbooks/connect`, {
    method: "POST",
    as,
  });
  const u = new URL(url);
  await api(`${u.pathname}${u.search}`, { as, redirect: "manual" });
  const realm = await realmOf(t.orgId);
  const books = fakeCosts(fakeQuickBooks.books(realm));
  const jobId = books.addCustomer("Riverside Clinic").id;
  const qb = `${base}/job-cost/quickbooks`;
  await call(`${qb}/link`, { method: "PUT", as, json: { customerId: jobId } });
  const q = `from=${window.from}&to=${window.to}`;
  const costLines = () => call<JobCostQboLinesDto>(`${qb}/lines?${q}`, { as });
  const poLines = () => call<JobCostQboPoLinesDto>(`${qb}/purchase-orders?${q}`, { as });
  const pick = (source: string) => ({ source, sovLineId: lineId, category: "material" });
  const importCosts = async () => {
    const r = await costLines();
    const fresh = r.lines.filter((l) => l.imported === null).map((l) => pick(l.source));
    return call(`${qb}/import`, { method: "POST", as, json: { ...window, lines: fresh } });
  };
  const importPos = async () => {
    const r = await poLines();
    const fresh = r.lines.filter((l) => l.imported === null).map((l) => pick(l.source));
    return call(`${qb}/purchase-orders/import`, {
      method: "POST",
      as,
      json: { ...window, lines: fresh },
    });
  };
  const jobCost = () => call<JobCostDto>(`${base}/job-cost`, { as });
  return {
    ...t,
    as,
    base,
    realm,
    books,
    jobId,
    lineId,
    costLines,
    poLines,
    importCosts,
    importPos,
    jobCost,
  };
}

describe("QuickBooks vendor ids", () => {
  let c: Awaited<ReturnType<typeof company>>;
  beforeAll(async () => {
    c = await company();
  });

  it("keeps the vendor's QuickBooks id on an imported cost and purchase order", async () => {
    c.books.addExpense({
      txnType: "Bill",
      txnDate: "2026-09-03",
      docNumber: "INV-1",
      vendorName: "Graybar Electric",
      vendorId: "56",
      lines: [{ customerId: c.jobId, accountName: "Job Materials", amountCents: 100_000 }],
    });
    c.books.addPurchaseOrder({
      txnDate: "2026-09-04",
      docNumber: "1001",
      vendorName: "Graybar Electric",
      vendorId: "56",
      lines: [{ customerId: c.jobId, accountName: "Job Materials", amountCents: 500_000 }],
    });
    const before = await c.costLines();
    expect(before.lines[0]).toMatchObject({ vendor: "Graybar Electric", savedAs: null });
    await c.importCosts();
    await c.importPos();
    const entry = await testDb()
      .select()
      .from(jobCostEntries)
      .where(eq(jobCostEntries.orgId, c.orgId))
      .get();
    expect(entry).toMatchObject({ vendor: "Graybar Electric", qboVendorId: `${c.realm}:56` });
    const order = await testDb()
      .select()
      .from(jobCostCommitments)
      .where(eq(jobCostCommitments.orgId, c.orgId))
      .get();
    expect(order).toMatchObject({ vendor: "Graybar Electric", qboVendorId: `${c.realm}:56` });
  });

  it("imports the vendor under the name saved here after a rename in PayApps and in QuickBooks", async () => {
    const d = await c.jobCost();
    const order = d.commitments[0];
    // The buyer renames the order's vendor here; QuickBooks later renames the vendor too.
    await call(`${c.base}/job-cost/commitments/${order?.id}`, {
      method: "PATCH",
      as: c.as,
      json: { vendor: "Graybar" },
    });
    c.books.addExpense({
      txnType: "Bill",
      txnDate: "2026-10-03",
      docNumber: "INV-2",
      vendorName: "Graybar Electric Company, Inc.",
      vendorId: "56",
      lines: [{ customerId: c.jobId, accountName: "Job Materials", amountCents: 40_000 }],
    });
    const listed = await c.costLines();
    const fresh = listed.lines.find((l) => l.docNumber === "INV-2");
    expect(fresh).toMatchObject({
      vendor: "Graybar Electric Company, Inc.",
      savedAs: "Graybar",
    });
    // The line imported before keeps no "saved as" note: it is already imported.
    await c.importCosts();
    const after = await c.jobCost();
    const inv2 = after.entries.find((e) => e.reference?.includes("INV-2"));
    expect(inv2?.vendor).toBe("Graybar");
    // Amounts are QuickBooks', untouched by the naming.
    expect(inv2?.amountCents).toBe(40_000);
  });

  it("gives a vendor new to the import the company's spelling of the same company", async () => {
    await call(`${c.base}/job-cost/commitments`, {
      method: "POST",
      as: c.as,
      expect: 201,
      json: {
        sovLineId: c.lineId,
        kind: "purchase_order",
        category: "material",
        vendor: "ABC Supply",
        committedOn: "2026-09-01",
        amountCents: 100_000,
      },
    });
    c.books.addExpense({
      txnType: "Bill",
      txnDate: "2026-10-10",
      docNumber: "ABC-9",
      vendorName: "abc supply, inc.",
      vendorId: "77",
      lines: [{ customerId: c.jobId, accountName: "Job Materials", amountCents: 25_000 }],
    });
    c.books.addExpense({
      txnType: "Bill",
      txnDate: "2026-10-11",
      docNumber: "W-1",
      vendorName: "ABC Supply West",
      vendorId: "78",
      lines: [{ customerId: c.jobId, accountName: "Job Materials", amountCents: 10_000 }],
    });
    const listed = await c.costLines();
    expect(listed.lines.find((l) => l.docNumber === "ABC-9")?.savedAs).toBe("ABC Supply");
    // A different company is never folded in.
    expect(listed.lines.find((l) => l.docNumber === "W-1")?.savedAs).toBeNull();
    await c.importCosts();
    const rows = await testDb()
      .select()
      .from(jobCostEntries)
      .where(
        and(eq(jobCostEntries.orgId, c.orgId), eq(jobCostEntries.qboVendorId, `${c.realm}:77`)),
      )
      .all();
    expect(rows.map((r) => r.vendor)).toEqual(["ABC Supply"]);
  });

  it("takes the merged spelling for the next import of that vendor", async () => {
    // "Graybar" (renamed above) folded back into "Graybar Electric" on the Subs and suppliers page.
    await call(`/api/orgs/${c.orgId}/vendors/merge`, {
      method: "POST",
      as: c.as,
      json: { into: "Graybar Electric", from: ["Graybar"], sameCompany: true },
    });
    c.books.addExpense({
      txnType: "Bill",
      txnDate: "2026-11-03",
      docNumber: "INV-3",
      vendorName: "GBE",
      vendorId: "56",
      lines: [{ customerId: c.jobId, accountName: "Job Materials", amountCents: 7_500 }],
    });
    const listed = await c.costLines();
    expect(listed.lines.find((l) => l.docNumber === "INV-3")?.savedAs).toBe("Graybar Electric");
    await c.importCosts();
    const d = await c.jobCost();
    const graybar = d.entries.filter((e) => e.vendor?.startsWith("Graybar")).map((e) => e.vendor);
    expect(new Set(graybar)).toEqual(new Set(["Graybar Electric"]));
    expect(graybar).toHaveLength(3);
  });
});

it("never reads another company's saved names", async () => {
  const mine = await company();
  const other = await company();
  // The other company saved a cost under the same QuickBooks reference (as if one realm).
  const op = await other.jobCost();
  await testDb()
    .insert(jobCostEntries)
    .values({
      id: "jce_other_vendor",
      orgId: other.orgId,
      projectId: op.projectId,
      incurredOn: "2026-09-01",
      category: "material",
      amountCents: 1,
      vendor: "Someone Else's Name",
      qboVendorId: `${mine.realm}:56`,
    });
  mine.books.addExpense({
    txnType: "Bill",
    txnDate: "2026-09-03",
    vendorName: "Graybar Electric",
    vendorId: "56",
    lines: [{ customerId: mine.jobId, accountName: "Job Materials", amountCents: 100_000 }],
  });
  const listed = await mine.costLines();
  expect(listed.lines[0]).toMatchObject({ vendor: "Graybar Electric", savedAs: null });
  await mine.importCosts();
  const d = await mine.jobCost();
  expect(d.entries[0]?.vendor).toBe("Graybar Electric");
});
