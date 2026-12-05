// The GC's cut on a certificate (certified below the invoice's line 8, not closed short) sent to
// QuickBooks as a credit memo on that invoice (docs/QUICKBOOKS.md, "A cut on the certificate"). The
// next application bills the cut again, so without the credit QuickBooks shows it open twice. Covers
// the A/R across both invoices, payments sent afterwards, a balance closed short afterwards, the
// application closed short instead, marking by hand, a lost response, roles and tenancy.
import type {
  PayAppDetailDto,
  PayAppQuickBooksDto,
  ProjectDetailDto,
  ProjectDto,
} from "@shared/api/types";
import { qboConnections } from "@worker/db/schema";
import { fakeQuickBooks } from "@worker/ports/accounting";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant, testDb } from "./helpers";

// A $100,000 job, 10% retainage; application #1 bills $50,000 of work, so line 8 (the invoice) is
// $45,000. Here the GC certifies $40,000: a $5,000 cut, billed again on application #2.
async function invoicedApp(opts: { certifiedAmountCents?: number } = {}) {
  const { orgId, userId: as } = await setupTenant("owner");
  await grantPlan(orgId, "crew", "active");
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Elm St clinic",
      number: "24-117",
      gcName: "Harbor Builders",
      originalContractSumCents: 10_000_000,
      retainagePctBps: 1000,
      storedRetainagePctBps: 1000,
    },
  });
  const base = `/api/orgs/${orgId}/projects/${p.id}`;
  const d = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Work", originalCents: 10_000_000 }] },
  });
  const a = await call<PayAppDetailDto>(`${base}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: "2026-10-01", periodTo: "2026-10-31", applicationDate: "2026-10-31" },
  });
  const appPath = `${base}/pay-apps/${a.id}`;
  await call(`${appPath}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId: d.sovLines[0]?.id,
          workThisPeriodCents: 5_000_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
  await call(`${appPath}/submit`, { method: "POST", as });
  if (opts.certifiedAmountCents !== undefined) {
    await call(`${appPath}/certify`, {
      method: "POST",
      as,
      json: { certifiedAmountCents: opts.certifiedAmountCents },
    });
  }
  const { url } = await call<{ url: string }>(`/api/orgs/${orgId}/quickbooks/connect`, {
    method: "POST",
    as,
  });
  const u = new URL(url);
  await api(`${u.pathname}${u.search}`, { as, redirect: "manual" });
  await call<PayAppQuickBooksDto>(`${appPath}/quickbooks`, { method: "POST", as });
  const conn = await testDb()
    .select()
    .from(qboConnections)
    .where(eq(qboConnections.orgId, orgId))
    .get();
  const books = fakeQuickBooks.books(conn?.realmId ?? "");
  const invoice = await books.findInvoiceByDocNumber("PA24-117-01");
  if (!invoice) throw new Error("invoice not sent");
  return {
    orgId,
    as,
    base,
    appPath,
    books,
    sovLineId: d.sovLines[0]?.id,
    invoiceId: invoice.id,
    customerId: invoice.customerId,
  };
}

type T = Awaited<ReturnType<typeof invoicedApp>>;
const certUrl = (t: T) => `${t.appPath}/quickbooks/certificate-credit`;
const balance = async (t: T, id = t.invoiceId) => (await t.books.getInvoice(id))?.balanceCents;

async function pay(t: T, amountCents: number, send = true) {
  const paid = await call<PayAppDetailDto>(`${t.appPath}/payments`, {
    method: "POST",
    as: t.as,
    expect: 201,
    json: { amountCents, receivedOn: "2026-11-18", reference: "CHK-881" },
  });
  const id = paid.payments[paid.payments.length - 1]?.id;
  if (send) await call(`${t.appPath}/payments/${id}/quickbooks`, { method: "POST", as: t.as });
}

/** Application #2: $10,000 more work, so its line 8 is $9,000 plus the $5,000 cut billed again. */
async function secondApp(t: T) {
  const a = await call<PayAppDetailDto>(`${t.base}/pay-apps`, {
    method: "POST",
    as: t.as,
    expect: 201,
    json: { periodFrom: "2026-11-01", periodTo: "2026-11-30", applicationDate: "2026-11-30" },
  });
  const path = `${t.base}/pay-apps/${a.id}`;
  await call(`${path}/lines`, {
    method: "PUT",
    as: t.as,
    json: {
      lines: [
        {
          sovLineId: t.sovLineId,
          workThisPeriodCents: 1_000_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
  await call(`${path}/submit`, { method: "POST", as: t.as });
  await call<PayAppQuickBooksDto>(`${path}/quickbooks`, { method: "POST", as: t.as });
  const inv = await t.books.findInvoiceByDocNumber("PA24-117-02");
  if (!inv) throw new Error("second invoice not sent");
  return inv;
}

describe("the GC's cut on a certificate as a QuickBooks credit memo", () => {
  it("credits the cut on the earlier invoice, so A/R in QuickBooks counts it once", async () => {
    const t = await invoicedApp({ certifiedAmountCents: 4_000_000 });
    const before = await call<PayAppQuickBooksDto>(`${t.appPath}/quickbooks`, { as: t.as });
    expect(before.certificateCredit).toEqual({
      cents: 500_000,
      certifiedAmountCents: 4_000_000,
      invoiceTotalCents: 4_500_000,
      sent: null,
    });

    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    await call(certUrl(t), { method: "POST", as: viewer.id, expect: 403 });

    const out = await call<PayAppQuickBooksDto>(certUrl(t), { method: "POST", as: t.as });
    expect(out.certificateCredit?.sent).toMatchObject({
      docNumber: "CG24-117-01",
      byHand: false,
      applied: true,
      amountCents: 500_000,
    });
    expect(await balance(t)).toBe(4_000_000);
    const memo = await t.books.findCreditMemoByDocNumber("CG24-117-01");
    expect(memo).toMatchObject({ totalCents: 500_000, remainingCents: 0 });
    const created = t.books.calls.find((c) => c.method === "createCreditMemo")?.input as {
      lines: { amountCents: number; description: string; itemId: string }[];
    };
    expect(created.lines).toHaveLength(1);
    expect(created.lines[0]?.description).toMatch(
      /Certified by the GC at \$40,000\.00, below the \$45,000\.00 billed/,
    );
    const inv = await t.books.getInvoice(t.invoiceId);
    expect(created.lines[0]?.itemId).toBe(inv?.lines[0]?.itemId);

    // Once only.
    const again = await api(certUrl(t), { method: "POST", as: t.as });
    expect(again.status).toBe(409);
    expect(t.books.calls.filter((c) => c.method === "createCreditMemo")).toHaveLength(1);

    // The next application bills the cut again: $9,000 of new work plus the $5,000.
    const second = await secondApp(t);
    expect(second.totalCents).toBe(1_400_000);
    // Open across both invoices is the work to date less retainage ($60,000 x 0.9), counted once.
    expect(((await balance(t)) ?? 0) + second.balanceCents).toBe(5_400_000);

    // The certified payment then closes the earlier invoice.
    await pay(t, 4_000_000);
    expect(await balance(t)).toBe(0);

    const hist = await call<{ items: { action: string; text?: string }[] }>(
      `${t.appPath}/history`,
      { as: t.as },
    );
    expect(hist.items.map((i) => i.action)).toContain("quickbooks_certificate_credit_sent");
  });

  it("works after a payment is in QuickBooks, and a later short close credits only the short", async () => {
    const t = await invoicedApp({ certifiedAmountCents: 4_000_000 });
    await pay(t, 3_000_000);
    await call(certUrl(t), { method: "POST", as: t.as });
    expect(await balance(t)).toBe(1_000_000);
    // The GC backcharges the last $10,000 of the certified amount.
    await call(`${t.appPath}/close-short`, {
      method: "POST",
      as: t.as,
      json: { reason: "backcharge", closedOn: "2026-11-20" },
    });
    const q = await call<PayAppQuickBooksDto>(`${t.appPath}/quickbooks`, { as: t.as });
    // The sent certificate credit stays on the panel.
    expect(q.certificateCredit?.sent?.docNumber).toBe("CG24-117-01");
    const out = await call<PayAppQuickBooksDto>(`${t.appPath}/quickbooks/short-credit`, {
      method: "POST",
      as: t.as,
    });
    expect(out.shortCredit?.sent?.applied).toBe(true);
    const short = await t.books.findCreditMemoByDocNumber("CR24-117-01");
    expect(short?.totalCents).toBe(1_000_000);
    expect(await balance(t)).toBe(0);
  });

  it("leaves the cut to the balance closed short credit when the application is closed short", async () => {
    const t = await invoicedApp({ certifiedAmountCents: 4_400_000 });
    await pay(t, 4_000_000);
    await call(`${t.appPath}/close-short`, {
      method: "POST",
      as: t.as,
      json: { reason: "backcharge", closedOn: "2026-11-20" },
    });
    const q = await call<PayAppQuickBooksDto>(`${t.appPath}/quickbooks`, { as: t.as });
    expect(q.certificateCredit).toBeNull();
    const res = await api(certUrl(t), { method: "POST", as: t.as });
    expect(res.status).toBe(409);
    expect(t.books.creditMemos.size).toBe(0);
  });

  it("shows nothing without a cut, and refuses to send one", async () => {
    const t = await invoicedApp();
    const q = await call<PayAppQuickBooksDto>(`${t.appPath}/quickbooks`, { as: t.as });
    expect(q.certificateCredit).toBeNull();
    const res = await api(certUrl(t), { method: "POST", as: t.as });
    expect(res.status).toBe(409);
    expect(t.books.creditMemos.size).toBe(0);
  });

  it("sends nothing when QuickBooks shows something PayApps does not know about; marks by hand", async () => {
    const t = await invoicedApp({ certifiedAmountCents: 4_000_000 });
    // A payment the bookkeeper entered in QuickBooks directly.
    await t.books.recordPayment({
      customerId: t.customerId,
      totalCents: 200_000,
      applyTo: [{ invoiceId: t.invoiceId, amountCents: 200_000 }],
    });
    const res = await api(certUrl(t), { method: "POST", as: t.as });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      "quickbooks_balance_mismatch",
    );
    expect(t.books.creditMemos.size).toBe(0);
    const marked = await call<PayAppQuickBooksDto>(`${certUrl(t)}?already=1`, {
      method: "POST",
      as: t.as,
    });
    expect(marked.certificateCredit?.sent).toMatchObject({ byHand: true, creditMemoId: null });
    expect(t.books.creditMemos.size).toBe(0);
  });

  it("records a credit memo a lost response already created, without a second one", async () => {
    const t = await invoicedApp({ certifiedAmountCents: 4_000_000 });
    const item = [...t.books.items.values()].find((i) => i.name === "Contract Billing");
    const memo = await t.books.createCreditMemo({
      customerId: t.customerId,
      docNumber: "CG24-117-01",
      lines: [{ itemId: item?.id ?? "", amountCents: 500_000 }],
    });
    const out = await call<PayAppQuickBooksDto>(certUrl(t), { method: "POST", as: t.as });
    expect(out.certificateCredit?.sent).toMatchObject({ creditMemoId: memo.id, applied: true });
    expect(t.books.creditMemos.size).toBe(1);
    expect(await balance(t)).toBe(4_000_000);
  });

  it("another company cannot send this company's credit", async () => {
    const t = await invoicedApp({ certifiedAmountCents: 4_000_000 });
    const other = await setupTenant("owner");
    await grantPlan(other.orgId, "crew", "active");
    const res = await api(certUrl(t), { method: "POST", as: other.userId });
    expect(res.status).toBe(404);
    expect(t.books.creditMemos.size).toBe(0);
  });
});
