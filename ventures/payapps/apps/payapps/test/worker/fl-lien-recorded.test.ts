// Florida's Claim of Lien as recorded (PUT .../notices/fl/claim-of-lien/recorded, services/payapps/
// fl-claim-of-lien.ts) on a real local D1: the day recorded, the clerk's book and page and the day
// served on the owner are saved and returned on the draft with § 713.08(4)(c)'s 15-day serve-by day;
// the cash report reminds to serve until a served day is saved (worded once the 15 days pass), and a
// recorded claim ends the lien deadline's "record by" line; the job history; the plan, role and
// input gates; and tenant isolation.

import type {
  FlClaimOfLienDto,
  JobEventDto,
  PayAppDetailDto,
  ProjectDetailDto,
  ProjectDto,
} from "@shared/api/types";
import type { CashReport } from "@shared/cash-report";
import { describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant } from "./helpers";

const day = (offset: number) => {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + offset))
    .toISOString()
    .slice(0, 10);
};

// One year on, the same month and day (29 February to 28 February), as § 713.22(1) is counted.
const yearAfter = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const last = new Date(Date.UTC(y + 1, m, 0)).getUTCDate();
  return `${y + 1}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
};

async function floridaJob() {
  const t = await setupTenant("owner");
  const created = await call<ProjectDto>(`/api/orgs/${t.orgId}/projects`, {
    method: "POST",
    as: t.userId,
    expect: 201,
    json: {
      name: "Bayshore Medical Office",
      gcName: "Gulf Coast Builders LLC",
      ownerName: "Bayshore MOB Holdings LLC",
      originalContractSumCents: 1_000_000,
    },
  });
  const base = `/api/orgs/${t.orgId}/projects/${created.id}`;
  const as = t.userId;
  // Billed last month, $5,000 unpaid, so the lien deadline has something to protect.
  const project = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Electrical", originalCents: 1_000_000 }] },
  });
  const month = day(-30).slice(0, 7);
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
  return {
    ...t,
    base,
    projectId: created.id,
    save: (json: Record<string, unknown>, who = as) =>
      api(`${base}/notices/fl/claim-of-lien/recorded`, { method: "PUT", as: who, json }),
    draft: () => call<FlClaimOfLienDto>(`${base}/notices/fl/claim-of-lien`, { as }),
    cashActions: async () => {
      const r = await call<CashReport>(`/api/orgs/${t.orgId}/reports/cash`, { as });
      return (r.projects.find((p) => p.id === created.id)?.actions ?? []).join(" ");
    },
    history: () =>
      call<{ items: JobEventDto[] }>(`${base}/history`, { as }).then((r) =>
        r.items.filter((e) => e.action === "fl_lien_recorded_set").map((e) => e.text),
      ),
  };
}

describe("Florida claim of lien as recorded", () => {
  it("needs Crew; saves, reminds until served, ends the record-by line, and logs", async () => {
    const j = await floridaJob();
    expect((await j.draft()).recorded).toBeNull();
    expect((await j.save({ recordedOn: day(-3) })).status).toBe(402);

    await grantPlan(j.orgId, "crew", "active");
    // A Florida lien deadline from a saved last day: the cash page says when to record by.
    await call(j.base, {
      method: "PATCH",
      as: j.userId,
      json: { lienState: "FL", lastFurnishedOn: day(-80) },
    });
    expect(await j.cashActions()).toMatch(/Florida lien deadline/);
    expect(await j.cashActions()).not.toMatch(/claim of lien recorded/);

    // Recorded three days ago, not served: 12 days left of the 15.
    const res = await j.save({ recordedOn: day(-3), recording: " OR Book 1234, Page 567 " });
    expect(res.status).toBe(200);
    let o = await j.draft();
    expect(o.recorded).toEqual({
      recordedOn: day(-3),
      recording: "OR Book 1234, Page 567",
      servedOn: null,
      serveBy: day(12),
      enforceBy: yearAfter(day(-3)),
      contestServedOn: null,
      contestSuitBy: null,
    });
    // A year to sue is far off: no § 713.22 line yet.
    expect(await j.cashActions()).not.toMatch(/713\.22/);
    let a = await j.cashActions();
    expect(a).toContain(
      `Florida claim of lien recorded ${day(-3)}: serve it on the owner in 12 days, by ${day(12)}`,
    );
    expect(a).toContain("§ 713.08(4)(c)");
    // The lien deadline's line is gone once the claim is recorded.
    expect(a).not.toMatch(/Florida lien deadline/);

    // Recorded 20 days ago and still not served: the late wording.
    await j.save({ recordedOn: day(-20), recording: "OR Book 1234, Page 567" });
    a = await j.cashActions();
    expect(a).toContain(`no service on the owner is saved; it was due by ${day(-5)}`);
    expect(a).toContain("voidable");

    // Served: the reminder stops.
    await j.save({ recordedOn: day(-20), recording: "OR Book 1234, Page 567", servedOn: day(-18) });
    o = await j.draft();
    expect(o.recorded?.servedOn).toBe(day(-18));
    expect(await j.cashActions()).not.toMatch(/claim of lien recorded/);

    // The same save twice logs once; clearing clears all three.
    await j.save({ recordedOn: day(-20), recording: "OR Book 1234, Page 567", servedOn: day(-18) });
    await j.save({ recordedOn: null });
    expect((await j.draft()).recorded).toBeNull();
    const texts = await j.history();
    expect(texts).toHaveLength(4);
    expect(texts).toContain(
      `Florida claim of lien recorded ${day(-20)} (OR Book 1234, Page 567), served on the owner ${day(-18)}`,
    );
    expect(texts).toContain(
      `Florida claim of lien recorded ${day(-3)} (OR Book 1234, Page 567), not yet served on the owner`,
    );
    expect(texts).toContain("Florida claim of lien: recording cleared");
  });

  it("§ 713.22: the lien's last year and an owner's notice of contest reach the cash page", async () => {
    const j = await floridaJob();
    await grantPlan(j.orgId, "crew", "active");
    await call(j.base, {
      method: "PATCH",
      as: j.userId,
      json: { lienState: "FL", lastFurnishedOn: day(-400) },
    });
    // Recorded 340 days ago and served: the year ends in the reminder's 60-day window.
    const recordedOn = day(-340);
    const enforceBy = yearAfter(recordedOn);
    await j.save({ recordedOn, servedOn: day(-338) });
    let o = await j.draft();
    expect(o.recorded?.enforceBy).toBe(enforceBy);
    let a = await j.cashActions();
    expect(a).toContain(
      `Florida claim of lien recorded ${recordedOn} ($5,000.00 owed): the lien lasts until ${enforceBy}`,
    );
    expect(a).toContain("1 year after recording, Fla. Stat. § 713.22(1)");

    // The owner's notice of contest served on you ten days ago: 50 days left to sue.
    expect(
      (await j.save({ recordedOn, servedOn: day(-338), contestServedOn: day(-10) })).status,
    ).toBe(200);
    o = await j.draft();
    expect(o.recorded?.contestServedOn).toBe(day(-10));
    expect(o.recorded?.contestSuitBy).toBe(day(50));
    a = await j.cashActions();
    expect(a).toContain(
      `the owner's notice of contest was served on you ${day(-10)}, so a suit to enforce the lien must be brought by ${day(50)}, in 50 days (60 days after service, Fla. Stat. § 713.22(2)), or the lien is extinguished automatically`,
    );
    expect(a).not.toContain("the lien lasts until");

    // A save without the field keeps it; 70 days on, the late wording.
    await j.save({ recordedOn, servedOn: day(-338) });
    expect((await j.draft()).recorded?.contestServedOn).toBe(day(-10));
    await j.save({ recordedOn, servedOn: day(-338), contestServedOn: day(-70) });
    a = await j.cashActions();
    expect(a).toContain(
      `ended ${day(-10)}. Unless a suit to enforce the lien was brought by then, the lien was extinguished automatically`,
    );

    // A contest before the recording is refused; clearing the recording clears the contest.
    expect((await j.save({ recordedOn, contestServedOn: day(-341) })).status).toBe(400);
    expect((await j.save({ recordedOn: null, contestServedOn: day(-1) })).status).toBe(400);
    await j.save({ recordedOn: null });
    expect((await j.draft()).recorded).toBeNull();
    const texts = await j.history();
    expect(texts).toContain(
      `Florida claim of lien recorded ${recordedOn}, served on the owner ${day(-338)}; owner's notice of contest served on you ${day(-10)}`,
    );
  });

  it("refuses bad input; viewers cannot save; another org sees 404", async () => {
    const j = await floridaJob();
    await grantPlan(j.orgId, "crew", "active");
    expect((await j.save({ recordedOn: null, servedOn: day(-1) })).status).toBe(400);
    expect((await j.save({ recordedOn: "2026-13-40" })).status).toBe(400);
    expect((await j.save({ recordedOn: day(-1), recording: "x".repeat(121) })).status).toBe(400);
    const viewer = await createTestUser();
    await addToOrg(j.orgId, viewer.id, "viewer");
    expect((await j.save({ recordedOn: day(-1) }, viewer.id)).status).toBe(403);
    const other = await setupTenant("owner");
    await grantPlan(other.orgId, "crew", "active");
    expect((await j.save({ recordedOn: day(-1) }, other.userId)).status).toBe(404);
    const crossed = j.base.replace(j.orgId, other.orgId);
    const steal = await api(`${crossed}/notices/fl/claim-of-lien/recorded`, {
      method: "PUT",
      as: other.userId,
      json: { recordedOn: day(-1) },
    });
    expect(steal.status).toBe(404);
    expect((await j.draft()).recorded).toBeNull();
  });
});
