// Line 7 counts the GC's certificate: a cut is billed again on the next application, once, and a
// certificate entered after the next application was sent never changes that one (real local D1).
import type { PayAppDetailDto, ProjectDetailDto, ProjectDto } from "@shared/api/types";
import { beforeAll, describe, expect, it } from "vitest";
import { api, call, grantPlan, setupTenant } from "./helpers";

let as: string;
let orgId: string;

const line = (sovLineId: string, work: number) => ({
  sovLineId,
  workThisPeriodCents: work,
  storedMaterialsCents: 0,
  retainageReleasedCents: 0,
});

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  orgId = t.orgId;
  await grantPlan(orgId);
});

async function job(name: string): Promise<{ base: string; lineId: string }> {
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name,
      gcName: "Example Builders",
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
    json: { lines: [line(lineId, work)] },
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
const read = (base: string, id: string) => call<PayAppDetailDto>(`${base}/pay-apps/${id}`, { as });

describe("line 7 and the GC's certificate", () => {
  it("bills a certificate cut again on the next application", async () => {
    const { base, lineId } = await job("Cut then rebill");
    const a1 = await bill(base, lineId, 1, 2_000_000);
    expect(a1.computed.summary.currentPaymentDueCents).toBe(1_800_000);
    await submit(base, a1.id);
    // The GC cuts $2,000 of work it does not see in place.
    await certify(base, a1.id, 1_600_000);
    const a2 = await bill(base, lineId, 2, 1_000_000);
    expect(a2.computed.summary).toMatchObject({
      totalEarnedLessRetainageCents: 2_700_000,
      lessPreviousCertificatesCents: 1_600_000,
      previousCertificateGapCents: 200_000,
      currentPaymentDueCents: 1_100_000,
    });
    // The documents the GC receives say why line 7 is not #1's line 6.
    const csv = await (await api(`${base}/pay-apps/${a2.id}/summary.csv`, { as })).text();
    expect(csv).toContain("Line 7 note");
    expect(csv).toContain("$2,000.00 less than was applied for");
    const plain = await (await api(`${base}/pay-apps/${a1.id}/summary.csv`, { as })).text();
    expect(plain).not.toContain("Line 7 note");
    await submit(base, a2.id);
    const a3 = await bill(base, lineId, 3, 0);
    // #2 was certified as applied for (not certified yet): the cut is not billed a second time.
    expect(a3.computed.summary.lessPreviousCertificatesCents).toBe(2_700_000);
    expect(a3.computed.summary.previousCertificateGapCents).toBe(0);
  });

  it("a certificate entered after the next application was sent reaches the one after", async () => {
    const { base, lineId } = await job("Late certificate");
    const a1 = await bill(base, lineId, 1, 2_000_000);
    await submit(base, a1.id);
    const a2 = await bill(base, lineId, 2, 1_000_000);
    await submit(base, a2.id);
    const before = await read(base, a2.id);
    await certify(base, a1.id, 1_600_000);
    const after = await read(base, a2.id);
    expect(after.computed.summary).toEqual(before.computed.summary);
    expect(after.computed.summary.currentPaymentDueCents).toBe(900_000);
    const a3 = await bill(base, lineId, 3, 0);
    expect(a3.computed.summary).toMatchObject({
      lessPreviousCertificatesCents: 2_700_000 - 200_000,
      previousCertificateGapCents: 200_000,
      currentPaymentDueCents: 200_000,
    });
  });
});
