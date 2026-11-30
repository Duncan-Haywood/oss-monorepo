// A joint check's supplier share sent to QuickBooks as a bill payment to the supplier
// (docs/QUICKBOOKS.md, "Joint checks"): the form's options (vendor matched by name, oldest bills
// ticked, bank accounts), the check itself first, the share spread over the bills picked, refused
// when they owe less, marked by hand, the history, deleting the payment, roles and tenancy.
import type {
  PayAppDetailDto,
  PayAppQuickBooksDto,
  ProjectDetailDto,
  ProjectDto,
  QuickBooksJointShareOptionsDto,
} from "@shared/api/types";
import { qboConnections } from "@worker/db/schema";
import { fakeQuickBooks } from "@worker/ports/accounting";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant, testDb } from "./helpers";

// A $100,000 job, 10% retainage; application #1 bills $50,000 of work, so the invoice is $45,000.
// The GC pays $40,000 by a joint check with ABC Supply, $12,000 of it the supplier's.
async function jointCheckApp(opts: { joint?: boolean } = {}) {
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
  const abc = books.addVendor("ABC Supply, Inc.");
  books.addVendor("Rexel");
  const oldBill = books.addBill({
    vendorId: abc.id,
    totalCents: 800_000,
    docNumber: "S-1001",
    txnDate: "2026-10-03",
  });
  const newBill = books.addBill({
    vendorId: abc.id,
    totalCents: 900_000,
    docNumber: "S-1044",
    txnDate: "2026-10-24",
  });
  const bank = books.addBankAccount("Operating checking");
  const paid = await call<PayAppDetailDto>(`${appPath}/payments`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      amountCents: 4_000_000,
      receivedOn: "2026-11-18",
      reference: "CHK-881",
      ...(opts.joint === false ? {} : { jointPayee: "ABC Supply", jointPayeeCents: 1_200_000 }),
    },
  });
  const paymentId = paid.payments[0]?.id ?? "";
  return {
    orgId,
    as,
    appPath,
    books,
    abc,
    oldBill,
    newBill,
    bank,
    paymentId,
    shareUrl: `${appPath}/payments/${paymentId}/quickbooks/joint-share`,
    sendCheck: () =>
      call(`${appPath}/payments/${paymentId}/quickbooks`, { method: "POST", as }),
  };
}

describe("a joint check's supplier share as a QuickBooks bill payment", () => {
  it("offers the matched vendor, its open bills with the oldest covering the share, and the banks", async () => {
    const t = await jointCheckApp();
    const o = await call<QuickBooksJointShareOptionsDto>(t.shareUrl, { as: t.as });
    expect(o.payee).toBe("ABC Supply");
    expect(o.shareCents).toBe(1_200_000);
    expect(o.matchedVendorId).toBe(t.abc.id);
    expect(o.vendorId).toBe(t.abc.id);
    expect(o.bills.map((b) => [b.docNumber, b.balanceCents])).toEqual([
      ["S-1001", 800_000],
      ["S-1044", 900_000],
    ]);
    expect(o.suggestedBillIds).toEqual([t.oldBill.id, t.newBill.id]);
    expect(o.bankAccounts).toEqual([{ id: t.bank.id, name: "Operating checking" }]);
    // Another vendor's bills on request; an unknown vendor refused.
    const rexel = o.vendors.find((v) => v.displayName === "Rexel");
    const other = await call<QuickBooksJointShareOptionsDto>(
      `${t.shareUrl}?vendorId=${rexel?.id}`,
      { as: t.as },
    );
    expect(other.bills).toEqual([]);
    await call(`${t.shareUrl}?vendorId=9999`, { as: t.as, expect: 400 });
  });

  it("waits for the check itself, then pays the bills oldest first, once, and logs it", async () => {
    const t = await jointCheckApp();
    const body = {
      vendorId: t.abc.id,
      bankAccountId: t.bank.id,
      billIds: [t.newBill.id, t.oldBill.id],
    };
    await call(t.shareUrl, { method: "POST", as: t.as, json: body, expect: 409 });
    expect(t.books.calls.filter((c) => c.method === "payBills")).toHaveLength(0);

    await t.sendCheck();
    const out = await call<PayAppQuickBooksDto>(t.shareUrl, {
      method: "POST",
      as: t.as,
      json: body,
    });
    const calls = t.books.calls.filter((c) => c.method === "payBills");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.input).toMatchObject({
      vendorId: t.abc.id,
      bankAccountId: t.bank.id,
      totalCents: 1_200_000,
      txnDate: "2026-11-18",
      docNumber: "CHK-881",
      applyTo: [
        { billId: t.oldBill.id, amountCents: 800_000 },
        { billId: t.newBill.id, amountCents: 400_000 },
      ],
    });
    expect((await t.books.listOpenBills(t.abc.id)).map((b) => b.balanceCents)).toEqual([500_000]);
    const row = out.payments.find((p) => p.paymentId === t.paymentId);
    expect(row?.jointShare).toMatchObject({
      byHand: false,
      vendorName: "ABC Supply, Inc.",
      bankAccountName: "Operating checking",
      amountCents: 1_200_000,
    });
    expect(row?.jointShare?.qboBillPaymentId).toBeTruthy();

    await call(t.shareUrl, { method: "POST", as: t.as, json: body, expect: 409 });
    expect(t.books.calls.filter((c) => c.method === "payBills")).toHaveLength(1);

    const history = await call<{ items: { text: string }[] }>(`${t.appPath}/history`, {
      as: t.as,
    });
    expect(history.items.map((i) => i.text)).toContainEqual(
      "Supplier's share of $12,000.00 on a joint check sent to QuickBooks as a bill payment to ABC Supply, Inc.",
    );
  });

  it("refuses bills that owe less than the share, and sends nothing", async () => {
    const t = await jointCheckApp();
    await t.sendCheck();
    const res = await api(t.shareUrl, {
      method: "POST",
      as: t.as,
      json: { vendorId: t.abc.id, bankAccountId: t.bank.id, billIds: [t.newBill.id] },
    });
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("have $9,000.00 open; the supplier's share is $12,000.00");
    // A bank account that is not one of the company's bank accounts.
    await call(t.shareUrl, {
      method: "POST",
      as: t.as,
      json: { vendorId: t.abc.id, bankAccountId: "77777", billIds: [t.oldBill.id, t.newBill.id] },
      expect: 400,
    });
    expect(t.books.calls.filter((c) => c.method === "payBills")).toHaveLength(0);
  });

  it("marks a share entered by hand, and warns about both when the payment is deleted", async () => {
    const t = await jointCheckApp();
    await t.sendCheck();
    const out = await call<PayAppQuickBooksDto>(t.shareUrl, {
      method: "POST",
      as: t.as,
      json: { alreadyInQuickBooks: true },
    });
    expect(out.payments[0]?.jointShare).toMatchObject({ byHand: true, qboBillPaymentId: null });
    expect(t.books.calls.filter((c) => c.method === "payBills")).toHaveLength(0);
    const res = await api(`${t.appPath}/payments/${t.paymentId}`, { method: "DELETE", as: t.as });
    expect(res.status).toBe(409);
    expect(await res.text()).toContain("so is the supplier's share");
  });

  it("refuses a payment that is not a joint check, a viewer and another company", async () => {
    const plain = await jointCheckApp({ joint: false });
    await call(plain.shareUrl, { as: plain.as, expect: 409 });
    const t = await jointCheckApp();
    const viewer = await createTestUser();
    await addToOrg(t.orgId, viewer.id, "viewer");
    await call(t.shareUrl, { as: viewer.id, expect: 403 });
    await call(t.shareUrl, {
      method: "POST",
      as: viewer.id,
      json: { alreadyInQuickBooks: true },
      expect: 403,
    });
    const stranger = await setupTenant("owner");
    const res = await api(t.shareUrl, { as: stranger.userId });
    expect([403, 404]).toContain(res.status);
  });
});
