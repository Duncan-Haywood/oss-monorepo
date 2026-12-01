// The company's subs and suppliers (/api/orgs/:orgId/vendors): spellings grouped across jobs,
// commitments, costs and sub certificates; a merge renames them all and moves no amount; the plan
// gate, the viewer role, a cross-company merge needing confirmation, and no reach into another
// company's names.
import type {
  EstimateDetailDto,
  JobCostDto,
  ProjectDetailDto,
  ProjectDto,
  VendorDirectoryDto,
  VendorMergeResultDto,
} from "@shared/api/types";
import { describe, expect, it } from "vitest";
import { addToOrg, call, createTestUser, grantPlan, setupTenant } from "./helpers";

async function company(plan: string | null = "crew") {
  const t = await setupTenant("owner");
  if (plan) await grantPlan(t.orgId, plan, "active");
  return { ...t, as: t.userId };
}

async function job(orgId: string, as: string, name: string) {
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: { name, gcName: "Copper State Builders", originalContractSumCents: 10_000_000 },
  });
  const base = `/api/orgs/${orgId}/projects/${p.id}`;
  const d = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Rough-in", originalCents: 10_000_000 }] },
  });
  return { jc: `${base}/job-cost`, line: d.sovLines[0]?.id ?? "" };
}

async function commit(jc: string, as: string, vendor: string, amountCents: number, line: string) {
  return call<{ id: string }>(`${jc}/commitments`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      sovLineId: line,
      kind: "purchase_order",
      category: "material",
      vendor,
      committedOn: "2026-10-01",
      amountCents,
    },
  });
}

/** An estimate with one material line from `vendor`, moved to `status` ("draft" leaves it). */
async function bid(orgId: string, as: string, vendor: string, status: "draft" | "sent" | "lost") {
  const base = `/api/orgs/${orgId}/estimates`;
  const e = await call<EstimateDetailDto>(base, {
    method: "POST",
    as,
    expect: 201,
    json: { name: `Bid with ${vendor}`, gcName: "Harbor Builders" },
  });
  await call(`${base}/${e.id}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          bidItem: "Rough-in",
          category: "material",
          description: "Wire and boxes",
          quantityMilli: 1_000,
          unit: "LS",
          unitCostMicros: 12_345_000_000,
          vendor,
        },
      ],
    },
  });
  if (status !== "draft") await call(`${base}/${e.id}`, { method: "PATCH", as, json: { status } });
  return `${base}/${e.id}`;
}

describe("subs and suppliers", () => {
  it("lists and merges the spellings on open estimates' bid lines, never a lost bid's", async () => {
    const { orgId, as } = await company();
    const a = await job(orgId, as, "Mesa Clinic TI");
    await commit(a.jc, as, "ABC Supply", 1_000_000, a.line);
    const draft = await bid(orgId, as, "abc supply, inc.", "draft");
    const sent = await bid(orgId, as, "A.B.C. Supply Co", "sent");
    const lost = await bid(orgId, as, "ABC Supply Inc", "lost");
    const onlyBid = await bid(orgId, as, "Graybar", "draft");
    const before = await call<EstimateDetailDto>(draft, { as });

    const d = await call<VendorDirectoryDto>(`/api/orgs/${orgId}/vendors`, { as });
    expect(d.duplicates).toBe(1);
    expect(d.groups[0]).toMatchObject({ preferred: "ABC Supply", commitments: 1, bidLines: 2 });
    // The lost bid's spelling is not offered: its lines stay as bid.
    expect(d.groups[0]?.spellings.map((s) => s.name)).toEqual([
      "ABC Supply",
      "A.B.C. Supply Co",
      "abc supply, inc.",
    ]);
    // A supplier on a bid line only is listed too.
    expect(d.groups.find((g) => g.preferred === "Graybar")).toMatchObject({
      bidLines: 1,
      commitments: 0,
    });

    const r = await call<VendorMergeResultDto>(`/api/orgs/${orgId}/vendors/merge`, {
      method: "POST",
      as,
      json: {
        into: "ABC Supply",
        from: ["abc supply, inc.", "A.B.C. Supply Co", "ABC Supply Inc"],
      },
    });
    expect(r).toMatchObject({ commitments: 0, costs: 0, certificates: 0, bidLines: 2 });
    const afterDraft = await call<EstimateDetailDto>(draft, { as });
    expect(afterDraft.lines.map((l) => l.vendor)).toEqual(["ABC Supply"]);
    expect(afterDraft.totals).toEqual(before.totals);
    const afterSent = await call<EstimateDetailDto>(sent, { as });
    expect(afterSent.lines.map((l) => l.vendor)).toEqual(["ABC Supply"]);
    const afterLost = await call<EstimateDetailDto>(lost, { as });
    expect(afterLost.lines.map((l) => l.vendor)).toEqual(["ABC Supply Inc"]);
    const g = await call<EstimateDetailDto>(onlyBid, { as });
    expect(g.lines.map((l) => l.vendor)).toEqual(["Graybar"]);

    // A spelling saved only on a lost bid is not on the company's open work: refused.
    await call(`/api/orgs/${orgId}/vendors/merge`, {
      method: "POST",
      as,
      expect: 400,
      json: { into: "ABC Supply", from: ["ABC Supply Inc"] },
    });
  });

  it("lists two spellings as one company and merges them on every job, amounts unchanged", async () => {
    const { orgId, as } = await company();
    const a = await job(orgId, as, "Mesa Clinic TI");
    const b = await job(orgId, as, "Tempe Library");
    await commit(a.jc, as, "ABC Supply", 1_000_000, a.line);
    await commit(a.jc, as, "ABC Supply", 200_000, a.line);
    const odd = await commit(b.jc, as, "abc supply, inc.", 500_000, b.line);
    await commit(b.jc, as, "Graybar", 300_000, b.line);
    await call(`${b.jc}/entries`, {
      method: "POST",
      as,
      expect: 201,
      json: {
        entries: [
          {
            sovLineId: b.line,
            incurredOn: "2026-10-20",
            category: "material",
            amountCents: 125_000,
            vendor: "abc supply, inc.",
            commitmentId: odd.id,
          },
        ],
      },
    });
    await call(`/api/orgs/${orgId}/sub-certificates`, {
      method: "POST",
      as,
      expect: 201,
      json: { vendor: "A.B.C. Supply Co", kind: "general_liability", expiresOn: "2027-06-30" },
    });
    const before = await call<JobCostDto>(b.jc, { as });

    const d = await call<VendorDirectoryDto>(`/api/orgs/${orgId}/vendors`, { as });
    expect(d.duplicates).toBe(1);
    expect(d.canEdit).toBe(true);
    expect(d.groups[0]).toMatchObject({
      preferred: "ABC Supply",
      commitments: 3,
      costs: 1,
      certificates: 1,
      committedCents: 1_700_000,
    });
    expect(d.groups[0]?.spellings.map((s) => s.name)).toEqual([
      "ABC Supply",
      "abc supply, inc.",
      "A.B.C. Supply Co",
    ]);

    const r = await call<VendorMergeResultDto>(`/api/orgs/${orgId}/vendors/merge`, {
      method: "POST",
      as,
      json: { into: "ABC Supply", from: ["abc supply, inc.", "A.B.C. Supply Co"] },
    });
    expect(r).toEqual({
      into: "ABC Supply",
      merged: expect.arrayContaining(["abc supply, inc.", "A.B.C. Supply Co"]),
      commitments: 1,
      costs: 1,
      certificates: 1,
      bidLines: 0,
    });

    const after = await call<VendorDirectoryDto>(`/api/orgs/${orgId}/vendors`, { as });
    expect(after.duplicates).toBe(0);
    expect(after.groups.map((g) => g.preferred)).toEqual(["ABC Supply", "Graybar"]);
    expect(after.groups[0]?.spellings).toHaveLength(1);
    const jcAfter = await call<JobCostDto>(b.jc, { as });
    expect(jcAfter.report.totals).toEqual(before.report.totals);
    expect(JSON.stringify(jcAfter)).not.toContain("abc supply, inc.");
  });

  it("asks before merging names that read as different companies", async () => {
    const { orgId, as } = await company();
    const a = await job(orgId, as, "Mesa Clinic TI");
    await commit(a.jc, as, "Ferguson", 100_000, a.line);
    await commit(a.jc, as, "Fergusen", 100_000, a.line);
    const url = `/api/orgs/${orgId}/vendors/merge`;
    await call(url, {
      method: "POST",
      as,
      expect: 400,
      json: { into: "Ferguson", from: ["Fergusen"] },
    });
    const r = await call<VendorMergeResultDto>(url, {
      method: "POST",
      as,
      json: { into: "Ferguson", from: ["Fergusen"], sameCompany: true },
    });
    expect(r.commitments).toBe(1);
    // A name no row carries is refused, not silently "merged".
    await call(url, {
      method: "POST",
      as,
      expect: 400,
      json: { into: "Ferguson", from: ["Fergusen"], sameCompany: true },
    });
  });

  it("gates merging on the plan and the editor role; every member reads", async () => {
    const { orgId, as } = await company(null);
    const d = await call<VendorDirectoryDto>(`/api/orgs/${orgId}/vendors`, { as });
    expect(d).toEqual({ groups: [], duplicates: 0, canEdit: false });
    await call(`/api/orgs/${orgId}/vendors/merge`, {
      method: "POST",
      as,
      expect: 402,
      json: { into: "ABC Supply", from: ["abc supply inc"] },
    });

    const paid = await company();
    const viewer = await createTestUser();
    await addToOrg(paid.orgId, viewer.id, "viewer");
    await call(`/api/orgs/${paid.orgId}/vendors`, { as: viewer.id });
    await call(`/api/orgs/${paid.orgId}/vendors/merge`, {
      method: "POST",
      as: viewer.id,
      expect: 403,
      json: { into: "ABC Supply", from: ["abc supply inc"] },
    });
  });

  it("never reads or renames another company's names", async () => {
    const mine = await company();
    const theirs = await company();
    const a = await job(theirs.orgId, theirs.as, "Their job");
    await commit(a.jc, theirs.as, "abc supply, inc.", 100_000, a.line);
    const m = await job(mine.orgId, mine.as, "My job");
    await commit(m.jc, mine.as, "ABC Supply", 100_000, m.line);

    const d = await call<VendorDirectoryDto>(`/api/orgs/${mine.orgId}/vendors`, { as: mine.as });
    expect(d.groups.flatMap((g) => g.spellings.map((s) => s.name))).toEqual(["ABC Supply"]);
    await call(`/api/orgs/${mine.orgId}/vendors/merge`, {
      method: "POST",
      as: mine.as,
      expect: 400,
      json: { into: "ABC Supply", from: ["abc supply, inc."] },
    });
    const t = await call<VendorDirectoryDto>(`/api/orgs/${theirs.orgId}/vendors`, {
      as: theirs.as,
    });
    expect(t.groups[0]?.preferred).toBe("abc supply, inc.");
    // Nor can a member of one company call the other's route.
    await call(`/api/orgs/${theirs.orgId}/vendors`, { as: mine.as, expect: 404 });
  });
});
