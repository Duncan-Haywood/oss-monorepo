// The job's answers that decide a state's job-specific waiver form (migration 0112): Missouri residential
// real property (§ 429.016.27) and a Massachusetts notice of contract (c. 254 § 32). A yes
// marks the form `suggested` in the overview; no and not known leave it unmarked. Saved with the job's
// PATCH, kept in its history, and gated to the job's own company.

import type {
  PayAppDetailDto,
  ProjectDetailDto,
  ProjectDto,
  WaiverOverviewDto,
} from "@shared/api/types";
import { alternativeSuggested } from "@worker/services/payapps/waivers";
import { beforeAll, describe, expect, it } from "vitest";
import { api, call, setupTenant } from "./helpers";

let as: string;
let orgId: string;
let job: string;
let waivers: string;

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  orgId = t.orgId;
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Elm Street Duplex",
      gcName: "Example Homes",
      originalContractSumCents: 4_000_000,
    },
  });
  job = `/api/orgs/${orgId}/projects/${p.id}`;
  const d = await call<ProjectDetailDto>(`${job}/sov-lines`, {
    method: "POST",
    as,
    expect: 201,
    json: { itemNumber: "1", description: "Framing", originalCents: 4_000_000 },
  });
  const app = await call<PayAppDetailDto>(`${job}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: "2026-10-01", periodTo: "2026-10-31", applicationDate: "2026-10-31" },
  });
  await call(`${job}/pay-apps/${app.id}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId: d.sovLines[0]?.id,
          workThisPeriodCents: 1_000_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
  waivers = `${job}/pay-apps/${app.id}/waivers`;
});

const suggested = (o: WaiverOverviewDto) =>
  o.alternatives.filter((f) => f.suggested).map((f) => f.id);

describe("waiver form facts on the job", () => {
  it("only a recorded yes suggests a job-specific form", () => {
    const none = { moResidentialProperty: null, maNoticeOfContract: null };
    const mo = "MO/unconditional-final/statutory-residential";
    const ma = "MA/conditional-progress/statutory-partial-subordination";
    expect(alternativeSuggested(mo, none)).toBe(false);
    expect(alternativeSuggested(mo, { ...none, moResidentialProperty: false })).toBe(false);
    expect(alternativeSuggested(mo, { ...none, moResidentialProperty: true })).toBe(true);
    expect(alternativeSuggested(mo, { ...none, maNoticeOfContract: true })).toBe(false);
    expect(alternativeSuggested(ma, { ...none, maNoticeOfContract: true })).toBe(true);
    expect(
      alternativeSuggested("AZ/conditional-progress/statutory", {
        ...none,
        moResidentialProperty: true,
      }),
    ).toBe(false);
  });

  it("Missouri: not known, then yes, then no; another field's PATCH leaves it alone", async () => {
    const mo = () => call<WaiverOverviewDto>(`${waivers}?state=MO`, { as });
    const first = await mo();
    expect(first.formFacts).toEqual({ moResidentialProperty: null, maNoticeOfContract: null });
    expect(suggested(first)).toEqual([]);

    const saved = await call<ProjectDetailDto>(job, {
      method: "PATCH",
      as,
      json: { moResidentialProperty: true },
    });
    expect(saved.moResidentialProperty).toBe(true);
    expect(suggested(await mo())).toEqual(["MO/unconditional-final/statutory-residential"]);
    // The same yes says nothing about Massachusetts.
    expect(suggested(await call<WaiverOverviewDto>(`${waivers}?state=MA`, { as }))).toEqual([]);

    await call(job, { method: "PATCH", as, json: { billingDay: 25 } });
    expect((await mo()).formFacts.moResidentialProperty).toBe(true);

    await call(job, { method: "PATCH", as, json: { moResidentialProperty: false } });
    expect(suggested(await mo())).toEqual([]);
    await call(job, { method: "PATCH", as, json: { moResidentialProperty: null } });
    expect((await mo()).formFacts.moResidentialProperty).toBeNull();

    const history = await call<{ items: { text: string }[] }>(`${job}/history`, { as });
    expect(history.items.some((e) => e.text.includes("Missouri residential real property"))).toBe(
      true,
    );
  });

  it("Massachusetts: a notice of contract suggests the § 32(4) partial waiver", async () => {
    await call(job, { method: "PATCH", as, json: { maNoticeOfContract: true } });
    const o = await call<WaiverOverviewDto>(`${waivers}?state=MA`, { as });
    expect(o.formFacts.maNoticeOfContract).toBe(true);
    expect(suggested(o)).toEqual(["MA/conditional-progress/statutory-partial-subordination"]);
    const bad = await api(job, { method: "PATCH", as, json: { maNoticeOfContract: "yes" } });
    expect(bad.status).toBe(400);
  });

  it("another company cannot set it", async () => {
    const other = await setupTenant("owner");
    const foreign = await api(job.replace(orgId, other.orgId), {
      method: "PATCH",
      as: other.userId,
      json: { moResidentialProperty: true },
    });
    expect(foreign.status).toBe(404);
    const theirs = await api(job, {
      method: "PATCH",
      as: other.userId,
      json: { moResidentialProperty: true },
    });
    expect([403, 404]).toContain(theirs.status);
    const o = await call<WaiverOverviewDto>(`${waivers}?state=MO`, { as });
    expect(o.formFacts.moResidentialProperty).toBeNull();
  });
});
