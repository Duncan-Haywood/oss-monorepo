// G702 line 7 is the sum of previous certificates: a GC's cut on one application is billed again on
// the next one, and an application already sent keeps the figures it was sent with.
import type { PayAppDetailDto, ProjectDetailDto, ProjectDto } from "@shared/api/types";
import { beforeAll, describe, expect, it } from "vitest";
import { api, call, grantPlan, setupTenant } from "./helpers";

let as: string;
let orgId: string;

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  orgId = t.orgId;
  await grantPlan(orgId);
});

async function newJob(name: string) {
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name,
      gcName: "Example Builders",
      originalContractSumCents: 10_000_000,
      retainagePctBps: 1000,
    },
  });
  const base = `/api/orgs/${orgId}/projects/${created.id}`;
  const project = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Work", originalCents: 10_000_000 }] },
  });
  return { base, lineId: project.sovLines[0]?.id ?? "" };
}

async function bill(base: string, lineId: string, month: number, work: number) {
  const mm = String(month).padStart(2, "0");
  const app = await call<PayAppDetailDto>(`${base}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      periodFrom: `2026-${mm}-01`,
      periodTo: `2026-${mm}-28`,
      applicationDate: `2026-${mm}-28`,
    },
  });
  return call<PayAppDetailDto>(`${base}/pay-apps/${app.id}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId: lineId,
          workThisPeriodCents: work,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
}

const submit = (base: string, id: string) =>
  call<PayAppDetailDto>(`${base}/pay-apps/${id}/submit`, { method: "POST", as });
const certify = (base: string, id: string, cents: number) =>
  call<PayAppDetailDto>(`${base}/pay-apps/${id}/certify`, {
    method: "POST",
    as,
    json: { certifiedAmountCents: cents },
  });
const get = (base: string, id: string) => call<PayAppDetailDto>(`${base}/pay-apps/${id}`, { as });

describe("line 7 from previous certificates", () => {
  it("bills a GC's cut again on the next application", async () => {
    const { base, lineId } = await newJob("Cut re-billed");
    const a1 = await bill(base, lineId, 1, 2_000_000); // line 8: $18,000
    await submit(base, a1.id);
    await certify(base, a1.id, 1_500_000); // the GC certified $15,000
    const a2 = await bill(base, lineId, 2, 1_000_000); // line 6: $27,000
    expect(a2.computed.summary).toMatchObject({
      totalEarnedLessRetainageCents: 2_700_000,
      lessPreviousCertificatesCents: 1_500_000,
      currentPaymentDueCents: 1_200_000, // $9,000 this month and the $3,000 cut
    });
    expect(a2.computed.summary.certificateDifferences).toMatchObject([
      { number: 1, appliedCents: 1_800_000, certifiedCents: 1_500_000, rebilledHere: true },
    ]);
    // Once sent, #2 keeps it.
    await submit(base, a2.id);
    expect((await get(base, a2.id)).computed.summary.currentPaymentDueCents).toBe(1_200_000);
    const summary = await (await api(`${base}/pay-apps/${a2.id}/summary.csv`, { as })).text();
    expect(summary).toContain("Line 7 is the sum of previous certificates");
  });

  it("does not change an application already submitted when an earlier one is certified later", async () => {
    const { base, lineId } = await newJob("Late certificate");
    const a1 = await bill(base, lineId, 1, 2_000_000);
    await submit(base, a1.id);
    const a2 = await bill(base, lineId, 2, 1_000_000);
    await submit(base, a2.id);
    await new Promise((r) => setTimeout(r, 5));
    await certify(base, a1.id, 1_500_000);
    const after = await get(base, a2.id);
    expect(after.computed.summary.lessPreviousCertificatesCents).toBe(1_800_000);
    expect(after.computed.summary.currentPaymentDueCents).toBe(900_000);
    expect(after.computed.summary.certificateDifferences).toEqual([]);
    const a3 = await bill(base, lineId, 3, 1_000_000); // line 6: $36,000
    expect(a3.computed.summary).toMatchObject({
      lessPreviousCertificatesCents: 1_500_000 + 900_000,
      currentPaymentDueCents: 3_600_000 - 2_400_000,
    });
    expect(a3.computed.summary.certificateDifferences[0]?.rebilledHere).toBe(true);
  });
});
