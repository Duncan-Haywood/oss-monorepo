// Florida Notice to Owner returned undelivered (Fla. Stat. § 713.18(3)), through the HTTP API: a
// mailed or carried notice that came back refused, unclaimed or not forwardable is served on the day
// it went, so a notice mailed after the 40 days stops waiting on a delivery date that will never come;
// set on the record or later by PATCH, cleared again, written to the job history, refused for a hand
// delivery or posting and alongside a delivery date, and gated by role and tenant like the log.

import type {
  FlNoticeSendDto,
  JobEventDto,
  NoticeOverviewDto,
  ProjectDto,
} from "@shared/api/types";
import { beforeAll, describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant } from "./helpers";

let as: string;
let orgId: string;
let base: string;

const day = (offset: number) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

const SEND = {
  recipient: "owner",
  recipientNameAddress: "Seagrape Holdings LLC\n910 Ocean Dr, Miami Beach FL 33139",
  method: "certified-mail",
  tracking: "9589 0710 5270 1111 2222 33",
};

beforeAll(async () => {
  const t = await setupTenant("owner");
  as = t.userId;
  orgId = t.orgId;
  await grantPlan(orgId, "crew", "active");
  const p = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Seagrape Condo Re-roof",
      gcName: "Atlantic GC Inc",
      originalContractSumCents: 900_000,
    },
  });
  base = `/api/orgs/${orgId}/projects/${p.id}`;
  // First day 42 days ago: past the 40-day mail-by (2 days ago), 3 days left of the 45.
  await call(`${base}/notices/fl/first-furnished`, {
    method: "PUT",
    as,
    json: { firstFurnishedOn: day(-42) },
  });
});

const record = (json: Record<string, unknown>) =>
  call<FlNoticeSendDto>(`${base}/notices/fl/sends`, {
    method: "POST",
    as,
    expect: 201,
    json: { ...SEND, ...json },
  });
const patch = (id: string, json: Record<string, unknown>, user = as) =>
  api(`${base}/notices/fl/sends/${id}`, { method: "PATCH", as: user, json });
const history = () =>
  call<{ items: JobEventDto[] }>(`${base}/history`, { as }).then((r) => r.items);

describe("Florida notice returned undelivered (§ 713.18(3))", () => {
  it("lists the ways back the statute names", async () => {
    const o = await call<NoticeOverviewDto>(`${base}/notices?state=FL`, { as });
    expect(o.fl?.returnReasons.map((r) => r.id)).toEqual([
      "refused",
      "moved-not-forwardable",
      "unclaimed",
      "not-deliverable",
    ]);
  });

  it("mailed after the 40 days waits on delivery until marked returned, then is served the day mailed", async () => {
    const s = await record({ sentOn: day(-1) });
    expect(s.basis).toBe("delivery");
    expect(s.servedOn).toBeNull();
    expect(s.returnedAs).toBeNull();

    const res = await patch(s.id, { returnedAs: "unclaimed" });
    expect(res.status).toBe(200);
    const back = (await res.json()) as FlNoticeSendDto;
    expect(back.returnedAs).toBe("unclaimed");
    expect(back.basis).toBe("returned");
    expect(back.servedOn).toBe(day(-1));
    expect(back.onTime).toBe(true);
    expect(back.timing).toContain("§ 713.18(3)");
    expect(back.timing).toContain("Keep the returned envelope");
    expect(back.deliveredOn).toBeNull();

    // Saved: the log reads it back the same way.
    const o = await call<NoticeOverviewDto>(`${base}/notices?state=FL`, { as });
    const again = o.fl?.sends.find((x) => x.id === s.id);
    expect(again?.basis).toBe("returned");
    expect(again?.servedOn).toBe(day(-1));

    const texts = (await history()).map((e) => e.text);
    expect(texts).toContain(
      `Florida Notice to Owner to the owner: returned unclaimed (§ 713.18(3)), served as of ${day(-1)}`,
    );

    // The same value again writes no second event.
    await patch(s.id, { returnedAs: "unclaimed" });
    const count = (await history()).filter((e) => e.action === "fl_notice_returned_set").length;
    expect(count).toBe(1);

    // A delivery date cannot stand beside it; clearing the return brings back the wait.
    expect((await patch(s.id, { deliveredOn: day(0) })).status).toBe(400);
    const cleared = (await (await patch(s.id, { returnedAs: null })).json()) as FlNoticeSendDto;
    expect(cleared.returnedAs).toBeNull();
    expect(cleared.servedOn).toBeNull();
    expect((await history()).map((e) => e.text)).toContain(
      "Florida Notice to Owner to the owner: no longer marked returned",
    );
  });

  it("can be recorded returned at once, by carrier too; the record's history says so", async () => {
    const s = await record({
      recipient: "contractor",
      recipientNameAddress: "Atlantic GC Inc\n1 SE 3rd Ave, Miami FL 33131",
      method: "common-carrier",
      sentOn: day(0),
      returnedAs: "refused",
      tracking: "1Z999AA10123456784",
    });
    expect(s.basis).toBe("returned");
    expect(s.servedOn).toBe(day(0));
    const h = (await history()).find(
      (e) => e.action === "fl_notice_recorded" && e.text.includes("the contractor"),
    );
    expect(h?.text).toBe(
      `Florida Notice to Owner to the contractor recorded as served by common carrier delivery service on ${day(0)}, returned refused, tracking number 1Z999AA10123456784`,
    );
  });

  it("mailed after the 45 days, returned or not, is still late", async () => {
    await call(`${base}/notices/fl/first-furnished`, {
      method: "PUT",
      as,
      json: { firstFurnishedOn: day(-60) },
    });
    const s = await record({ sentOn: day(-1), returnedAs: "moved-not-forwardable" });
    expect(s.onTime).toBe(false);
    expect(s.timing).toContain("complete defense");
    await call(`${base}/notices/fl/first-furnished`, {
      method: "PUT",
      as,
      json: { firstFurnishedOn: day(-42) },
    });
  });

  it("refuses a return the statute does not cover", async () => {
    for (const json of [
      { ...SEND, method: "hand-delivery", sentOn: day(0), returnedAs: "refused" },
      { ...SEND, method: "posting", sentOn: day(0), returnedAs: "unclaimed" },
      { ...SEND, sentOn: day(-1), deliveredOn: day(0), returnedAs: "refused" },
      { ...SEND, sentOn: day(0), returnedAs: "lost" },
    ]) {
      const res = await api(`${base}/notices/fl/sends`, { method: "POST", as, json });
      expect(res.status, JSON.stringify(json)).toBe(400);
    }
    const handed = await record({ method: "hand-delivery", sentOn: day(0) });
    expect((await patch(handed.id, { returnedAs: "refused" })).status).toBe(400);
    // An empty PATCH says nothing to change.
    expect((await patch(handed.id, {})).status).toBe(400);
  });

  it("viewers cannot mark one; another org sees 404", async () => {
    const mine = await record({ sentOn: day(-1) });
    const viewer = await createTestUser();
    await addToOrg(orgId, viewer.id, "viewer");
    expect((await patch(mine.id, { returnedAs: "refused" }, viewer.id)).status).toBe(403);

    const other = await setupTenant("owner");
    await grantPlan(other.orgId, "crew", "active");
    const crossed = base.replace(orgId, other.orgId);
    const res = await api(`${crossed}/notices/fl/sends/${mine.id}`, {
      method: "PATCH",
      as: other.userId,
      json: { returnedAs: "refused" },
    });
    expect(res.status).toBe(404);
    const o = await call<NoticeOverviewDto>(`${base}/notices?state=FL`, { as });
    expect(o.fl?.sends.find((x) => x.id === mine.id)?.returnedAs).toBeNull();
  });
});
