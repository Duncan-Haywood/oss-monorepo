// Florida's Claim of Lien (§ 713.08, services/payapps/fl-claim-of-lien.ts) through the HTTP API on a
// real local D1: the prefill from the job (the company, the GC, the owner, the county, the total value
// and the amount unpaid from the sent pay apps, the first and last days furnished, the 90-day record-by
// date, and the Notice to Owner and the contractor's copy recorded in the log, with the day each
// counts as served), the plan gate, the PDF, field errors, and tenant isolation.
import type {
  FlClaimOfLienDto,
  PayAppDetailDto,
  ProjectDetailDto,
  ProjectDto,
} from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { api, call, grantPlan, setupTenant } from "./helpers";

const lastMonth = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
};

async function billedFloridaJob(orgId: string, as: string, month: string) {
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Bayshore Medical Office",
      location: "4100 W Kennedy Blvd, Tampa FL 33609",
      gcName: "Gulf Coast Builders LLC",
      gcAddress: "200 N Ashley Dr, Tampa FL 33602",
      ownerName: "Bayshore MOB Holdings LLC",
      originalContractSumCents: 1_000_000,
      retainagePctBps: 1000,
      storedRetainagePctBps: 1000,
    },
  });
  const base = `/api/orgs/${orgId}/projects/${created.id}`;
  const project = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Electrical", originalCents: 1_000_000 }] },
  });
  const app = await call<PayAppDetailDto>(`${base}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: `${month}-01`, periodTo: `${month}-28`, applicationDate: `${month}-28` },
  });
  await call(`${base}/pay-apps/${app.id}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId: project.sovLines[0]?.id ?? "",
          workThisPeriodCents: 500_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
  await call(`${base}/pay-apps/${app.id}/submit`, { method: "POST", as });
  return base;
}

const FIELDS = {
  lienorName: "Test Mechanical",
  lienorAddress: "77 N Franklin St, Tampa, FL 33602",
  contractedWith: "Gulf Coast Builders LLC",
  workDescription: "Electrical labor and materials",
  propertyCounty: "Hillsborough",
  propertyDescription: "Lot 4, Block 2, Bayshore Commons, Plat Book 101, Page 22",
  owner: "Bayshore MOB Holdings LLC",
  totalValue: "$10,000.00",
  amountUnpaid: "$5,000.00",
  firstFurnishedOn: "2026-03-03",
  lastFurnishedOn: "2026-09-18",
};

describe("Florida claim of lien", () => {
  it("prefills from the job and its notices, needs Crew to print, and prints the PDF", async () => {
    const { orgId, userId: as } = await setupTenant("owner");
    const base = await billedFloridaJob(orgId, as, lastMonth());
    const draft = () => call<FlClaimOfLienDto>(`${base}/notices/fl/claim-of-lien`, { as });

    let o = await draft();
    expect(o.enabled).toBe(false);
    expect(o.notice.citation).toBe("Fla. Stat. § 713.08");
    expect(o.location).toBe("4100 W Kennedy Blvd, Tampa FL 33609");
    // $5,000 billed, 10% held: $4,500 due and unpaid plus $500 retainage.
    expect(o.contractSumToDateCents).toBe(1_000_000);
    expect(o.outstandingCents).toBe(450_000);
    expect(o.retainageHeldCents).toBe(50_000);
    expect(o.prefill).toMatchObject({
      notaryState: "Florida",
      lienorName: "Test Mechanical",
      contractedWith: "Gulf Coast Builders LLC",
      owner: "Bayshore MOB Holdings LLC",
      totalValue: "$10,000.00",
      amountUnpaid: "$5,000.00",
    });
    // The legal description is the user's; no days or notices saved yet.
    for (const k of ["propertyDescription", "firstFurnishedOn", "lastFurnishedOn", "ntoServedOn"]) {
      expect(o.prefill).not.toHaveProperty(k);
    }
    expect(o.recordBy).toBeNull();
    expect(o.ownerNoticeServed).toBe(false);
    const free = await api(`${base}/notices/fl/claim-of-lien.pdf`, {
      method: "POST",
      as,
      json: { fields: FIELDS },
    });
    expect(free.status).toBe(402);

    await grantPlan(orgId, "crew", "active");
    await call(`${base}`, {
      method: "PATCH",
      as,
      json: { lastFurnishedOn: "2026-09-18", propertyCounty: "Hillsborough" },
    });
    await call(`${base}/notices/fl/first-furnished`, {
      method: "PUT",
      as,
      json: { firstFurnishedOn: "2026-03-03" },
    });
    const send = (json: Record<string, unknown>) =>
      call(`${base}/notices/fl/sends`, { method: "POST", as, expect: 201, json });
    // Mailed certified within the 40 days: served the day mailed (§ 713.18(2)).
    await send({
      recipient: "owner",
      recipientNameAddress: "Bayshore MOB Holdings LLC\n4100 W Kennedy Blvd, Tampa FL 33609",
      method: "certified-mail",
      sentOn: "2026-03-20",
      tracking: "9589 0710 5270 1111 2222 33",
    });
    // By carrier: served when delivered.
    await send({
      recipient: "contractor",
      recipientNameAddress: "Gulf Coast Builders LLC\n200 N Ashley Dr, Tampa FL 33602",
      method: "common-carrier",
      sentOn: "2026-03-21",
      deliveredOn: "2026-03-24",
      tracking: "1Z999",
    });
    o = await draft();
    expect(o.enabled).toBe(true);
    expect(o.recordBy).toBe("2026-12-17");
    expect(o.ownerNoticeServed).toBe(true);
    expect(o.prefill).toMatchObject({
      propertyCounty: "Hillsborough",
      firstFurnishedOn: "2026-03-03",
      lastFurnishedOn: "2026-09-18",
      ntoServedOn: "2026-03-20",
      ntoServedBy: "Certified mail 9589 0710 5270 1111 2222 33",
      contractorCopyOn: "2026-03-24",
      contractorCopyBy: "Common carrier delivery service 1Z999",
    });
    expect(o.prefill).not.toHaveProperty("subcontractorName");

    const fields = {
      ...FIELDS,
      ntoServedOn: o.prefill.ntoServedOn,
      ntoServedBy: o.prefill.ntoServedBy,
    };
    const res = await api(`${base}/notices/fl/claim-of-lien.pdf`, {
      method: "POST",
      as,
      json: { fields },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toContain("florida-claim-of-lien.pdf");
    const body = await res.text();
    expect(body.startsWith("%PDF-")).toBe(true);
    expect(body).toContain("CLAIM OF LIEN");
    expect(body).toContain("Lot 4, Block 2, Bayshore Commons");

    // No legal description, nothing unpaid, or more unpaid than the total is a field error.
    for (const bad of [
      { ...FIELDS, propertyDescription: "" },
      { ...FIELDS, amountUnpaid: "$0.00" },
      { ...FIELDS, amountUnpaid: "$20,000.00" },
    ]) {
      const r = await api(`${base}/notices/fl/claim-of-lien.pdf`, {
        method: "POST",
        as,
        json: { fields: bad },
      });
      expect(r.status).toBe(400);
    }

    // Another company sees nothing.
    const other = await setupTenant("owner");
    const crossed = base.replace(orgId, other.orgId);
    expect((await api(`${crossed}/notices/fl/claim-of-lien`, { as: other.userId })).status).toBe(
      404,
    );
    expect((await api(`${base}/notices/fl/claim-of-lien`, { as: other.userId })).status).toBe(404);
    const steal = await api(`${base}/notices/fl/claim-of-lien.pdf`, {
      method: "POST",
      as: other.userId,
      json: { fields: FIELDS },
    });
    expect(steal.status).toBe(404);
  });
});
