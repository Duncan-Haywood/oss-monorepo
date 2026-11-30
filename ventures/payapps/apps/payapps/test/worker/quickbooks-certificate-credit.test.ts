// The GC's cut on an application (certified below its invoice) credited on that invoice in
// QuickBooks once a later application bills it again, without a short close (docs/QUICKBOOKS.md,
// "Certified below billed"): it waits for the later invoice; it credits exactly the cut, on the
// later application's date; payments sent afterwards and a later short close still reconcile; a
// balance QuickBooks shows that PayApps cannot account for sends nothing; tenancy.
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

// A $100,000 job, 10% retainage. Application #1 bills $50,000 of work: line 8 (invoice
// PA24-117-01) is $45,000. The GC certifies $40,000, a $5,000 cut. Application #2 bills $10,000 more:
// its line 8 is $9,000 plus the $5,000 cut billed again, $14,000.
async function cutJob() {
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
  const sovLineId = d.sovLines[0]?.id;
  const bill = async (month: number, work: number) => {
    const mm = String(month).padStart(2, "0");
    const a = await call<PayAppDetailDto>(`${base}/pay-apps`, {
      method: "POST",
      as,
      expect: 201,
      json: {
        periodFrom: `2026-${mm}-01`,
        periodTo: `2026-${mm}-28`,
        applicationDate: `2026-${mm}-28`,
      },
    });
    await call(`${base}/pay-apps/${a.id}/lines`, {
      method: "PUT",
      as,
      json: {
        lines: [
          {
            sovLineId,
            workThisPeriodCents: work,
            storedMaterialsCents: 0,
            retainageReleasedCents: 0,
          },
        ],
      },
    });
    return `${base}/pay-apps/${a.id}`;
  };
  const app1 = await bill(9, 5_000_000);
  await call(`${app1}/submit`, { method: "POST", as });
  await call(`${app1}/certify`, { method: "POST", as, json: { certifiedAmountCents: 4_000_000 } });
  const { url } = await call<{ url: string }>(`/api/orgs/${orgId}/quickbooks/connect`, {
    method: "POST",
    as,
  });
  const u = new URL(url);
  await api(`${u.pathname}${u.search}`, { as, redirect: "manual" });
  await call<PayAppQuickBooksDto>(`${app1}/quickbooks`, { method: "POST", as });
  const conn = await testDb()
    .select()
    .from(qboConnections)
    .where(eq(qboConnections.orgId, orgId))
    .get();
  const books = fakeQuickBooks.books(conn?.realmId ?? "");
  const invoice = await books.findInvoiceByDocNumber("PA24-117-01");
  if (!invoice) throw new Error("invoice not sent");
  /** Bills, submits and sends application #2 to QuickBooks. */
  const rebill = async (opts: { submit?: boolean; send?: boolean } = {}) => {
    const app2 = await bill(10, 1_000_000);
    if (opts.submit !== false) await call(`${app2}/submit`, { method: "POST", as });
    if (opts.submit !== false && opts.send !== false) {
      await call(`${app2}/quickbooks`, { method: "POST", as });
    }
    return app2;
  };
  const pay = async (cents: number) => {
    const paid = await call<PayAppDetailDto>(`${app1}/payments`, {
      method: "POST",
      as,
      expect: 201,
      json: { amountCents: cents, receivedOn: "2026-10-20", reference: "CHK-881" },
    });
    return paid.payments[paid.payments.length - 1]?.id ?? "";
  };
  const sendPay = (paymentId: string) =>
    call<PayAppQuickBooksDto>(`${app1}/payments/${paymentId}/quickbooks`, { method: "POST", as });
  return {
    orgId,
    as,
    app1,
    books,
    invoiceId: invoice.id,
    customerId: invoice.customerId,
    rebill,
    pay,
    sendPay,
  };
}

type Job = Awaited<ReturnType<typeof cutJob>>;
const cutUrl = (t: Job) => `${t.app1}/quickbooks/certificate-credit`;
const balance = async (t: Job) => (await t.books.getInvoice(t.invoiceId))?.balanceCents;
const panel = (t: Job) => call<PayAppQuickBooksDto>(`${t.app1}/quickbooks`, { as: t.as });

describe("the GC's cut as a QuickBooks credit memo once billed again", () => {
  it("waits for the later application's invoice, then credits the cut once", async () => {
    const t = await cutJob();
    const sentPayment = await t.pay(4_000_000);
    await t.sendPay(sentPayment);
    // Paid as certified: QuickBooks shows the $5,000 cut open on invoice #1.
    expect(await balance(t)).toBe(500_000);

    let q = await panel(t);
    expect(q.certificateCredit).toMatchObject({
      cutCents: 500_000,
      certifiedCents: 4_000_000,
      rebilledOn: null,
      sent: null,
    });
    expect(q.certificateCredit?.waitingFor).toMatch(/next application bills the cut again/);
    expect((await api(cutUrl(t), { method: "POST", as: t.as })).status).toBe(409);

    const app2 = await t.rebill({ submit: false });
    q = await panel(t);
    expect(q.certificateCredit?.waitingFor).toMatch(/Application #2 bills the cut again: submit/);
    await call(`${app2}/submit`, { method: "POST", as: t.as });
    q = await panel(t);
    expect(q.certificateCredit?.waitingFor).toMatch(/Send application #2 to QuickBooks first/);
    expect((await api(cutUrl(t), { method: "POST", as: t.as })).status).toBe(409);
    await call(`${app2}/quickbooks`, { method: "POST", as: t.as });
    const later = await t.books.findInvoiceByDocNumber("PA24-117-02");
    expect(later?.totalCents).toBe(1_400_000);
    q = await panel(t);
    expect(q.certificateCredit?.waitingFor).toBeNull();
    expect(q.certificateCredit?.rebilledOn).toMatchObject({ number: 2, inQuickBooks: true });

    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    await call(cutUrl(t), { method: "POST", as: viewer.id, expect: 403 });

    const out = await call<PayAppQuickBooksDto>(cutUrl(t), { method: "POST", as: t.as });
    expect(out.certificateCredit?.sent).toMatchObject({
      docNumber: "CC24-117-01",
      byHand: false,
      applied: true,
    });
    expect(await balance(t)).toBe(0);
    // The GC's open A/R in QuickBooks is now only invoice #2, which carries the cut.
    expect((await t.books.getInvoice(later?.id ?? ""))?.balanceCents).toBe(1_400_000);
    const memo = await t.books.findCreditMemoByDocNumber("CC24-117-01");
    expect(memo).toMatchObject({ totalCents: 500_000, remainingCents: 0, txnDate: "2026-10-28" });
    const created = t.books.calls.find((c) => c.method === "createCreditMemo")?.input as {
      lines: { amountCents: number; description: string; itemId: string }[];
    };
    expect(created.lines).toHaveLength(1);
    expect(created.lines[0]?.description).toBe(
      "Certified by the GC at $40,000.00, below the $45,000.00 billed on pay application #1; billed again on pay application #2",
    );
    const inv = await t.books.getInvoice(t.invoiceId);
    expect(created.lines[0]?.itemId).toBe(inv?.lines[0]?.itemId);

    expect((await api(cutUrl(t), { method: "POST", as: t.as })).status).toBe(409);
    expect(t.books.calls.filter((c) => c.method === "createCreditMemo")).toHaveLength(1);
    const hist = await call<{ items: { action: string }[] }>(`${t.app1}/history`, { as: t.as });
    expect(hist.items.map((i) => i.action)).toContain("quickbooks_cut_credit_sent");
  });

  it("a payment sent after the credit still reconciles", async () => {
    const t = await cutJob();
    await t.rebill();
    await call(cutUrl(t), { method: "POST", as: t.as });
    expect(await balance(t)).toBe(4_000_000);
    const out = await t.sendPay(await t.pay(4_000_000));
    expect(out.payments[0]?.sent).not.toBeNull();
    expect(await balance(t)).toBe(0);
  });

  it("a short close after the credit carries only the balance closed short", async () => {
    const t = await cutJob();
    await t.rebill();
    await t.sendPay(await t.pay(3_800_000));
    await call(cutUrl(t), { method: "POST", as: t.as });
    expect(await balance(t)).toBe(200_000);
    await call(`${t.app1}/close-short`, {
      method: "POST",
      as: t.as,
      json: { reason: "backcharge", closedOn: "2026-11-05", note: null },
    });
    const q = await panel(t);
    // The cut's credit stays listed as sent; the short close's credit is the $2,000 alone.
    expect(q.certificateCredit?.sent?.docNumber).toBe("CC24-117-01");
    const out = await call<PayAppQuickBooksDto>(`${t.app1}/quickbooks/short-credit`, {
      method: "POST",
      as: t.as,
    });
    expect(out.shortCredit?.sent?.applied).toBe(true);
    expect((await t.books.findCreditMemoByDocNumber("CR24-117-01"))?.totalCents).toBe(200_000);
    expect(await balance(t)).toBe(0);
  });

  it("an application closed short is credited by the short close instead", async () => {
    const t = await cutJob();
    await t.rebill();
    await t.sendPay(await t.pay(3_800_000));
    await call(`${t.app1}/close-short`, {
      method: "POST",
      as: t.as,
      json: { reason: "backcharge", closedOn: "2026-11-05", note: null },
    });
    expect((await panel(t)).certificateCredit).toBeNull();
    expect((await api(cutUrl(t), { method: "POST", as: t.as })).status).toBe(409);
    expect(t.books.creditMemos.size).toBe(0);
  });

  it("sends nothing when QuickBooks shows a credit PayApps does not know about", async () => {
    const t = await cutJob();
    await t.rebill();
    await t.books.recordPayment({
      customerId: t.customerId,
      totalCents: 100_000,
      applyTo: [{ invoiceId: t.invoiceId, amountCents: 100_000 }],
    });
    const res = await api(cutUrl(t), { method: "POST", as: t.as });
    expect(res.status).toBe(409);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe(
      "quickbooks_balance_mismatch",
    );
    expect(t.books.creditMemos.size).toBe(0);
    const marked = await call<PayAppQuickBooksDto>(`${cutUrl(t)}?already=1`, {
      method: "POST",
      as: t.as,
    });
    expect(marked.certificateCredit?.sent).toMatchObject({ byHand: true, creditMemoId: null });
    expect(t.books.creditMemos.size).toBe(0);
  });

  it("no cut, no credit", async () => {
    const t = await cutJob();
    // The paid-in-full panel of application #2 (certified as applied for: nothing cut).
    const app2 = await t.rebill();
    const q = await call<PayAppQuickBooksDto>(`${app2}/quickbooks`, { as: t.as });
    expect(q.certificateCredit).toBeNull();
    expect(
      (await api(`${app2}/quickbooks/certificate-credit`, { method: "POST", as: t.as })).status,
    ).toBe(409);
  });

  it("another company cannot send this company's credit", async () => {
    const t = await cutJob();
    await t.rebill();
    const other = await setupTenant("owner");
    await grantPlan(other.orgId, "crew", "active");
    expect((await api(cutUrl(t), { method: "POST", as: other.userId })).status).toBe(404);
    const theirs = cutUrl(t).replace(`/orgs/${t.orgId}/`, `/orgs/${other.orgId}/`);
    expect((await api(theirs, { method: "POST", as: other.userId })).status).toBe(404);
    expect(t.books.creditMemos.size).toBe(0);
  });
});
