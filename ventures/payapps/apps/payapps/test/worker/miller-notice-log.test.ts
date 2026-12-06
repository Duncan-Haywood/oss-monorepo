// Miller Act 90-day notices sent (services/payapps/miller-notice.ts, src/shared/miller-log.ts)
// through the HTTP API on a real local D1: recording needs Crew and an editor, a mailed notice
// counts once its delivery date is entered, one delivered on time moves the job's date on to the
// suit's (the job page and the cash page stop asking for the notice), late and bad dates, the job
// history, a non-federal job refused, and tenant isolation.
import type {
  JobEventDto,
  MillerNoticeDto,
  MillerNoticeSendDto,
  PayAppDetailDto,
  ProjectDetailDto,
  ProjectDto,
} from "@shared/api/types";
import type { CashReport } from "@shared/cash-report";
import { addDays } from "@shared/lien-deadline";
import { describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, grantPlan, setupTenant } from "./helpers";

const today = () => new Date().toISOString().slice(0, 10);

async function billedFederalJob(orgId: string, as: string) {
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Hangar 3 lighting",
      location: "Joint Base Langley-Eustis, VA",
      gcName: "Bayside Mechanical Inc.",
      originalContractSumCents: 2_000_000,
      retainagePctBps: 1000,
      storedRetainagePctBps: 1000,
    },
  });
  const base = `/api/orgs/${orgId}/projects/${created.id}`;
  const project = await call<ProjectDetailDto>(`${base}/sov-lines/bulk`, {
    method: "POST",
    as,
    expect: 201,
    json: { lines: [{ itemNumber: "1", description: "Lighting", originalCents: 2_000_000 }] },
  });
  const from = addDays(today(), -70);
  const app = await call<PayAppDetailDto>(`${base}/pay-apps`, {
    method: "POST",
    as,
    expect: 201,
    json: { periodFrom: from, periodTo: addDays(from, 20), applicationDate: addDays(from, 20) },
  });
  await call(`${base}/pay-apps/${app.id}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId: project.sovLines[0]?.id ?? "",
          workThisPeriodCents: 2_000_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
  await call(`${base}/pay-apps/${app.id}/submit`, { method: "POST", as });
  return { base, projectId: created.id };
}

const PRIME = "Granite Federal Builders Inc.\n400 Commerce St, Norfolk VA 23510";

describe("Miller Act notices sent", () => {
  it("records, dates on delivery, moves the job on to the suit date, and logs history", async () => {
    const { orgId, userId: as } = await setupTenant("owner");
    const { base, projectId } = await billedFederalJob(orgId, as);
    const send = (json: Record<string, unknown>, user = as) =>
      api(`${base}/notices/miller/sends`, {
        method: "POST",
        as: user,
        json: { recipientNameAddress: PRIME, method: "certified-mail", sentOn: today(), ...json },
      });

    // Not federal yet, and on Free: the plan gate comes first (402), then the federal check (400).
    expect((await send({})).status).toBe(402);
    await grantPlan(orgId, "crew", "active");
    expect((await send({})).status).toBe(400);

    const last = addDays(today(), -60);
    await call(base, {
      method: "PATCH",
      as,
      json: {
        lienState: "VA",
        publicOwner: "federal",
        millerTier: "second",
        lastFurnishedOn: last,
      },
    });
    let o = await call<MillerNoticeDto>(`${base}/notices/miller`, { as });
    expect(o.sends).toEqual([]);
    expect(o.givenOn).toBeNull();
    expect(o.methods.map((m) => m.id)).toContain("summons-manner");
    const cash = async () => {
      const r = await call<CashReport>(`/api/orgs/${orgId}/reports/cash`, { as });
      return (r.projects.find((p) => p.id === projectId)?.actions ?? []).join(" ");
    };
    const due = o.noticeDueOn as string;
    expect(due).not.toBeNull();
    // About 30 days left: inside the 45-day reminder window.
    expect(await cash()).toMatch(/Miller Act notice deadline/);

    // Mailed today, delivery not known yet: recorded, but the notice is not given.
    const res = await send({
      tracking: "9407 1000 0000 0000 0000 00",
      amountClaimedCents: 2_000_000,
    });
    expect(res.status).toBe(201);
    const s = (await res.json()) as MillerNoticeSendDto;
    expect(s.givenOn).toBeNull();
    expect(s.timing).toContain("Enter the delivery date");
    let job = await call<ProjectDetailDto>(base, { as });
    expect(job.lienDeadline.kind === "deadline" && job.lienDeadline.deadline.label).toBe(
      "Miller Act notice deadline",
    );

    // Bad dates are refused.
    const early = await api(`${base}/notices/miller/sends/${s.id}`, {
      method: "PATCH",
      as,
      json: { deliveredOn: addDays(today(), -1) },
    });
    expect(early.status).toBe(400);
    expect((await send({ sentOn: "2026-02-30" })).status).toBe(400);

    // The receipt comes back: delivered in two days, well inside the 90.
    const delivered = addDays(today(), 2);
    const patched = await call<MillerNoticeSendDto>(`${base}/notices/miller/sends/${s.id}`, {
      method: "PATCH",
      as,
      json: { deliveredOn: delivered },
    });
    expect(patched.givenOn).toBe(delivered);
    expect(patched.onTime).toBe(true);
    o = await call<MillerNoticeDto>(`${base}/notices/miller`, { as });
    expect(o.givenOn).toBe(delivered);
    job = await call<ProjectDetailDto>(base, { as });
    if (job.lienDeadline.kind !== "deadline") throw new Error(job.lienDeadline.kind);
    expect(job.lienDeadline.deadline.label).toBe("Miller Act suit deadline");
    expect(job.lienDeadline.deadline.notes[0]).toContain(`delivered to the prime on ${delivered}`);
    expect(await cash()).not.toMatch(/Miller Act notice deadline/);

    // A late one is called late and does not count.
    const late = (await (
      await send({ method: "courier", sentOn: due, deliveredOn: addDays(due, 3) })
    ).json()) as MillerNoticeSendDto;
    expect(late.onTime).toBe(false);
    expect(late.timing).toContain(`after the notice was due on ${due}`);

    // The history says what was sent and when.
    const items = await call<{ items: JobEventDto[] }>(`${base}/history`, { as }).then(
      (r) => r.items,
    );
    expect(
      items.find((e) => e.action === "miller_notice_recorded" && e.subjectId === s.id)?.text,
    ).toBe(
      `Miller Act 90-day notice to the prime contractor recorded as sent by certified mail on ${today()}, tracking number 9407 1000 0000 0000 0000 00, claiming $20,000.00`,
    );
    expect(items.find((e) => e.action === "miller_notice_delivered_set")?.text).toBe(
      `Miller Act 90-day notice to the prime contractor: delivery date set to ${delivered}`,
    );

    // Deleting the delivered one puts the notice date back.
    const del = await api(`${base}/notices/miller/sends/${s.id}`, { method: "DELETE", as });
    expect(del.status).toBe(200);
    job = await call<ProjectDetailDto>(base, { as });
    expect(job.lienDeadline.kind === "deadline" && job.lienDeadline.deadline.label).toBe(
      "Miller Act notice deadline",
    );
    expect(await cash()).toMatch(/Miller Act notice deadline/);

    // Viewers read but cannot record; another company sees nothing.
    const viewer = await createTestUser();
    await addToOrg(orgId, viewer.id, "viewer");
    expect(
      (await call<MillerNoticeDto>(`${base}/notices/miller`, { as: viewer.id })).sends,
    ).toHaveLength(1);
    expect((await send({}, viewer.id)).status).toBe(403);
    const other = await setupTenant("owner");
    await grantPlan(other.orgId, "crew", "active");
    expect(
      (await api(`${base}/notices/miller/sends/${late.id}`, { method: "DELETE", as: other.userId }))
        .status,
    ).toBe(404);
    const crossed = base.replace(orgId, other.orgId);
    expect(
      (
        await api(`${crossed}/notices/miller/sends/${late.id}`, {
          method: "DELETE",
          as: other.userId,
        })
      ).status,
    ).toBe(404);
  });
});
