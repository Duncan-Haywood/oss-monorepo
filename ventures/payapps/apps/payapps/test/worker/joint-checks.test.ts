// Joint checks through the HTTP API on a real local D1: a payment made out to the contractor and a
// supplier is recorded whole, with the supplier and its share; the share is refused without a
// supplier, above the check or alone; the cash report and its CSV count it apart from the cash kept;
// the history names it.
import type {
  LowerTierWaiversDto,
  PayAppDetailDto,
  ProjectDetailDto,
  ProjectDto,
} from "@shared/api/types";
import type { CashReport } from "@shared/cash-report";
import { jointCheckPayees, jointCheckWaiverNote, jointPayeesWithoutWaiver } from "@shared/payments";
import { beforeEach, describe, expect, it } from "vitest";
import { api, call, grantPlan, setupTenant } from "./helpers";

// A $100,000 job, 10% retainage; application #1 bills $50,000 of work, so line 8 is $45,000.
async function submittedApp() {
  const { orgId, userId: as } = await setupTenant("owner");
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Elm St clinic",
      gcName: "Harbor Builders",
      originalContractSumCents: 10_000_000,
      retainagePctBps: 1000,
      storedRetainagePctBps: 1000,
    },
  });
  const base = `/api/orgs/${orgId}/projects/${created.id}`;
  const project = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Work", originalCents: 10_000_000 }] },
  });
  const app = await call<PayAppDetailDto>(`${base}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: "2026-01-01", periodTo: "2026-01-31", applicationDate: "2026-01-31" },
  });
  const sovLineId = project.sovLines[0]?.id ?? "";
  await call(`${base}/pay-apps/${app.id}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId,
          workThisPeriodCents: 5_000_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
  await call(`${base}/pay-apps/${app.id}/submit`, { method: "POST", as });
  return { orgId, as, base, appPath: `${base}/pay-apps/${app.id}` };
}

describe("joint checks", () => {
  let t: Awaited<ReturnType<typeof submittedApp>>;
  beforeEach(async () => {
    t = await submittedApp();
  });

  it("records the whole check, the supplier and its share; the cash report counts the share apart", async () => {
    const d = await call<PayAppDetailDto>(`${t.appPath}/payments`, {
      method: "POST",
      as: t.as,
      expect: 201,
      json: {
        amountCents: 4_500_000,
        receivedOn: "2026-02-20",
        reference: "1052",
        jointPayee: "  ABC Supply  ",
        jointPayeeCents: 1_200_000,
      },
    });
    expect(d.status).toBe("paid");
    expect(d.payments).toEqual([
      expect.objectContaining({
        amountCents: 4_500_000,
        reference: "1052",
        jointPayee: "ABC Supply",
        jointPayeeCents: 1_200_000,
      }),
    ]);
    const report = await call<CashReport>(`/api/orgs/${t.orgId}/reports/cash`, { as: t.as });
    expect(report.totals).toMatchObject({ paidCents: 4_500_000, jointToSuppliersCents: 1_200_000 });
    const csv = await (await api(`/api/orgs/${t.orgId}/reports/cash.csv`, { as: t.as })).text();
    const [header, row] = csv.split("\r\n");
    expect(header?.split(",").at(-1)).toBe("Paid by joint check to suppliers");
    expect(row?.split(",").at(-1)).toBe("12000");

    const history = await call<{ items: { text: string }[] }>(`${t.appPath}/history`, {
      as: t.as,
    });
    expect(history.items.map((i) => i.text)).toContainEqual(
      expect.stringContaining("a joint check with ABC Supply ($12,000.00 to them)"),
    );
  });

  it("the supplier's waiver, as the payments panel adds it, lands on the lower-tier list (Crew)", async () => {
    await grantPlan(t.orgId, "crew", "active");
    const d = await call<PayAppDetailDto>(`${t.appPath}/payments`, {
      method: "POST",
      as: t.as,
      expect: 201,
      json: {
        amountCents: 2_000_000,
        receivedOn: "2026-02-20",
        reference: "1052",
        jointPayee: "ABC Supply",
        jointPayeeCents: 800_000,
      },
    });
    const url = `${t.base}/lower-tier-waivers`;
    const list = () => call<LowerTierWaiversDto>(`${url}?payAppId=${d.id}`, { as: t.as });
    const [j] = jointPayeesWithoutWaiver(jointCheckPayees(d.payments), (await list()).items);
    if (!j) throw new Error("expected the supplier to be offered");
    // The same body components/payments.tsx (JointCheckWaivers) sends.
    await call(url, {
      method: "POST",
      as: t.as,
      expect: 201,
      json: {
        payAppId: d.id,
        party: j.party,
        partyKind: "supplier",
        kind: "unconditional-progress",
        throughDate: d.periodTo,
        amountCents: j.cents,
        note: jointCheckWaiverNote(j),
      },
    });
    const after = await list();
    expect(after.items).toEqual([
      expect.objectContaining({
        party: "ABC Supply",
        kind: "unconditional-progress",
        amountCents: 800_000,
        throughDate: "2026-01-31",
        note: "Paid $8,000.00 by joint check (check 1052), last received 2026-02-20.",
      }),
    ]);
    // Once listed, it is no longer offered.
    expect(jointPayeesWithoutWaiver(jointCheckPayees(d.payments), after.items)).toEqual([]);
  });

  it("a plain payment carries no joint payee", async () => {
    const d = await call<PayAppDetailDto>(`${t.appPath}/payments`, {
      method: "POST",
      as: t.as,
      expect: 201,
      json: { amountCents: 1_000_000, receivedOn: "2026-02-20" },
    });
    expect(d.payments[0]).toMatchObject({ jointPayee: null, jointPayeeCents: null });
  });

  it("refuses a share above the check, a share with no supplier and a supplier with no share", async () => {
    for (const json of [
      { jointPayee: "ABC Supply", jointPayeeCents: 1_000_001 },
      { jointPayeeCents: 100_000 },
      { jointPayee: "ABC Supply" },
    ]) {
      const res = await api(`${t.appPath}/payments`, {
        method: "POST",
        as: t.as,
        json: { amountCents: 1_000_000, receivedOn: "2026-02-20", ...json },
      });
      expect(res.status).toBe(409);
    }
    const d = await call<PayAppDetailDto>(t.appPath, { as: t.as });
    expect(d.payments).toEqual([]);
  });
});
