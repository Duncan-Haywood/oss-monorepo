// Florida's Contractor's Final Payment Affidavit (§ 713.06(3)(d)1, services/payapps/fl-final-affidavit.ts)
// through the HTTP API on a real local D1: the prefill from the job (the company, the owner, the final
// payment from the sent pay apps, a line per vendor on the job's subcontracts and purchase orders with
// no amount guessed), the plan gate, the PDF, "None", field errors, and tenant isolation.
import type {
  FlFinalAffidavitDto,
  PayAppDetailDto,
  ProjectDetailDto,
  ProjectDto,
} from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { distinctVendors } from "../../src/worker/services/payapps/fl-final-affidavit";
import { api, call, grantPlan, setupTenant } from "./helpers";

const lastMonth = () => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1)).toISOString().slice(0, 7);
};

async function billedJob(orgId: string, as: string, month: string, ownerName?: string) {
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Lake Nona Dental",
      gcName: "Lake Nona Dental Holdings LLC",
      ...(ownerName ? { ownerName } : {}),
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
    json: { lines: [{ itemNumber: "1", description: "Build-out", originalCents: 1_000_000 }] },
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
  contractorName: "Test Mechanical",
  owner: "Lake Nona Dental Holdings LLC",
  finalPaymentAmount: "$5,000.00",
  lienorsDue: "Bay Drywall Inc.: $1,200.00",
};

describe("Florida contractor's final payment affidavit", () => {
  it("prefills from the job and its commitments, needs Crew to print, and prints the PDF", async () => {
    const { orgId, userId: as } = await setupTenant("owner");
    const base = await billedJob(orgId, as, lastMonth());
    const draft = () => call<FlFinalAffidavitDto>(`${base}/notices/fl/final-affidavit`, { as });

    let o = await draft();
    expect(o.enabled).toBe(false);
    expect(o.notice.citation).toBe("Fla. Stat. § 713.06(3)(d)");
    // $5,000 billed, 10% held: $4,500 unpaid plus $500 retainage.
    expect(o.outstandingCents).toBe(450_000);
    expect(o.retainageHeldCents).toBe(50_000);
    // No owner saved: the party billed stands in, and the panel says so.
    expect(o.ownerFromJob).toBe(false);
    expect(o.vendors).toEqual([]);
    expect(o.prefill).toEqual({
      contractorName: "Test Mechanical",
      owner: "Lake Nona Dental Holdings LLC",
      finalPaymentAmount: "$5,000.00",
    });
    const free = await api(`${base}/notices/fl/final-affidavit.pdf`, {
      method: "POST",
      as,
      json: { fields: FIELDS },
    });
    expect(free.status).toBe(402);

    await grantPlan(orgId, "crew", "active");
    const commit = (vendor: string, kind: string, committedOn: string) =>
      call(`${base}/job-cost/commitments`, {
        method: "POST",
        as,
        expect: 201,
        json: {
          sovLineId: null,
          kind,
          category: kind === "subcontract" ? "subcontract" : "material",
          vendor,
          committedOn,
          amountCents: 300_000,
        },
      });
    await commit("Bay Drywall Inc.", "subcontract", "2026-03-01");
    await commit("Sunbelt Supply", "purchase_order", "2026-03-05");
    await commit("bay drywall inc.", "subcontract", "2026-04-01");
    await call(`${base}`, { method: "PATCH", as, json: { ownerName: "LN Dental Owner LLC" } });

    o = await draft();
    expect(o.enabled).toBe(true);
    expect(o.ownerFromJob).toBe(true);
    expect(o.vendors).toEqual(["Bay Drywall Inc.", "Sunbelt Supply"]);
    expect(o.prefill.owner).toBe("LN Dental Owner LLC");
    // Names only: no amount is guessed, so printing the prefill as is is refused.
    expect(o.prefill.lienorsDue).toBe("Bay Drywall Inc.: \nSunbelt Supply: ");
    const unfilled = await api(`${base}/notices/fl/final-affidavit.pdf`, {
      method: "POST",
      as,
      json: { fields: { ...FIELDS, lienorsDue: o.prefill.lienorsDue } },
    });
    expect(unfilled.status).toBe(400);
    expect(await unfilled.text()).toContain("Bay Drywall Inc.");

    const res = await api(`${base}/notices/fl/final-affidavit.pdf`, {
      method: "POST",
      as,
      json: {
        fields: { ...FIELDS, lienorsDue: "Bay Drywall Inc. $1,200.00\nSunbelt Supply - 340.50" },
      },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("application/pdf");
    expect(res.headers.get("Content-Disposition")).toContain("florida-final-payment-affidavit.pdf");
    const body = await res.text();
    expect(body.startsWith("%PDF-")).toBe(true);
    expect(body).toContain("FINAL PAYMENT AFFIDAVIT");
    // Each line normalised to "Name: $amount".
    expect(body).toContain("Bay Drywall Inc.: $1,200.00");
    expect(body).toContain("Sunbelt Supply: $340.50");

    const none = await api(`${base}/notices/fl/final-affidavit.pdf`, {
      method: "POST",
      as,
      json: { fields: { ...FIELDS, lienorsDue: "none" } },
    });
    expect(none.status).toBe(200);
    expect(await none.text()).toContain("None.");

    for (const bad of [
      { ...FIELDS, owner: "" },
      { ...FIELDS, finalPaymentAmount: "$0.00" },
      { ...FIELDS, lienorsDue: "" },
      { ...FIELDS, lienorsDue: "Bay Drywall Inc." },
    ]) {
      const r = await api(`${base}/notices/fl/final-affidavit.pdf`, {
        method: "POST",
        as,
        json: { fields: bad },
      });
      expect(r.status).toBe(400);
    }

    // Another company sees nothing.
    const other = await setupTenant("owner");
    const crossed = base.replace(orgId, other.orgId);
    expect((await api(`${crossed}/notices/fl/final-affidavit`, { as: other.userId })).status).toBe(
      404,
    );
    expect((await api(`${base}/notices/fl/final-affidavit`, { as: other.userId })).status).toBe(
      404,
    );
    const steal = await api(`${base}/notices/fl/final-affidavit.pdf`, {
      method: "POST",
      as: other.userId,
      json: { fields: FIELDS },
    });
    expect(steal.status).toBe(404);
  });

  it("lists each vendor once, first spelling kept", () => {
    expect(distinctVendors(["A Co", " a  co ", "", "B Co"])).toEqual(["A Co", "B Co"]);
  });
});
