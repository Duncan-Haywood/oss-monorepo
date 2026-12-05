// Deadline calendar feed (services/payapps/calendar-feed.ts): a member's own link, made and turned
// off through the API, and the public .ics a calendar app fetches with no session, on a real local D1.

import type { PayAppDetailDto, ProjectDetailDto, ProjectDto } from "@shared/api/types";
import { calendarFeeds, member } from "@worker/db/schema";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { addToOrg, api, call, createTestUser, setupTenant, testDb } from "./helpers";

interface Link {
  url: string;
  webcalUrl: string;
  setting: { enabled: boolean };
}

/** A job with application #1 sent 2026-11-20 under 30-day terms, so due 2026-12-20. */
async function jobWithSentApp(orgId: string, as: string) {
  const created = await call<ProjectDto>(`/api/orgs/${orgId}/projects`, {
    method: "POST",
    as,
    expect: 201,
    json: {
      name: "Riverside; School, Phase 2",
      gcName: "Harbor Builders",
      originalContractSumCents: 10_000_000,
      retainagePctBps: 1000,
      storedRetainagePctBps: 1000,
      payTermsDays: 30,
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
    json: { periodFrom: "2026-11-01", periodTo: "2026-11-20", applicationDate: "2026-11-20" },
  });
  await call(`${base}/pay-apps/${app.id}/lines`, {
    method: "PUT",
    as,
    json: {
      lines: [
        {
          sovLineId: project.sovLines[0]?.id ?? "",
          workThisPeriodCents: 4_000_000,
          storedMaterialsCents: 0,
          retainageReleasedCents: 0,
        },
      ],
    },
  });
  await call(`${base}/pay-apps/${app.id}/submit`, { method: "POST", as });
  return { projectId: created.id, payAppId: app.id };
}

const feedPath = (url: string) => new URL(url).pathname;

describe("deadline calendar feed", () => {
  it("is off by default; a viewer makes a link, the feed lists the due date, and turning it off ends it", async () => {
    const { orgId, userId: owner } = await setupTenant("owner");
    const { payAppId } = await jobWithSentApp(orgId, owner);
    const viewer = await createTestUser();
    await addToOrg(orgId, viewer.id, "viewer");
    const as = viewer.id;

    expect(await call(`/api/orgs/${orgId}/calendar`, { as })).toMatchObject({ enabled: false });
    const link = await call<Link>(`/api/orgs/${orgId}/calendar`, {
      method: "POST",
      as,
      expect: 201,
    });
    expect(link.setting.enabled).toBe(true);
    expect(link.url).toMatch(/^http:\/\/localhost:5173\/api\/calendar\/[A-Za-z0-9_-]{43}\.ics$/);
    expect(link.webcalUrl).toBe(link.url.replace("http://", "webcal://"));
    // Only a hash is stored: the token is nowhere in the row.
    const token = feedPath(link.url).split("/").pop()?.replace(".ics", "") ?? "";
    const [row] = await testDb()
      .select()
      .from(calendarFeeds)
      .where(and(eq(calendarFeeds.orgId, orgId), eq(calendarFeeds.userId, as)));
    expect(row?.tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(row)).not.toContain(token);

    // No session: the token alone.
    const res = await api(feedPath(link.url));
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/calendar; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toContain("no-store");
    const ics = await res.text();
    expect(ics).toContain("BEGIN:VCALENDAR");
    expect(ics).toContain("X-WR-CALNAME:Test Mechanical deadlines (PayApps)");
    expect(ics).toContain(`UID:payment-due-${payAppId}@localhost`);
    expect(ics).toContain("DTSTART;VALUE=DATE:20261220");
    expect(ics).toContain(
      String.raw`SUMMARY:Payment due: Riverside\; School\, Phase 2 #1\, $36\,000.00`,
    );
    const after = await call<{ lastFetchedAt: string | null }>(`/api/orgs/${orgId}/calendar`, {
      as,
    });
    expect(after.lastFetchedAt).not.toBeNull();

    // Another member of the same company sees only their own (none).
    expect(await call(`/api/orgs/${orgId}/calendar`, { as: owner })).toMatchObject({
      enabled: false,
    });

    await call(`/api/orgs/${orgId}/calendar`, { method: "DELETE", as });
    expect((await api(feedPath(link.url))).status).toBe(404);
  });

  it("a new link stops the old one; a member who leaves loses the feed; junk tokens are 404", async () => {
    const { orgId, userId: owner } = await setupTenant("owner");
    const pm = await createTestUser();
    await addToOrg(orgId, pm.id, "editor");
    const first = await call<Link>(`/api/orgs/${orgId}/calendar`, {
      method: "POST",
      as: pm.id,
      expect: 201,
    });
    const second = await call<Link>(`/api/orgs/${orgId}/calendar`, {
      method: "POST",
      as: pm.id,
      expect: 201,
    });
    expect(second.url).not.toBe(first.url);
    expect((await api(feedPath(first.url))).status).toBe(404);
    expect((await api(feedPath(second.url))).status).toBe(200);

    await testDb()
      .delete(member)
      .where(and(eq(member.organizationId, orgId), eq(member.userId, pm.id)));
    expect((await api(feedPath(second.url))).status).toBe(404);

    for (const junk of ["x.ics", `${"A".repeat(43)}.ics`, "../../me"]) {
      expect((await api(`/api/calendar/${junk}`)).status).toBe(404);
    }
    // Outsiders cannot reach another company's calendar settings.
    const stranger = await createTestUser();
    expect((await api(`/api/orgs/${orgId}/calendar`, { as: stranger.id })).status).toBe(404);
    expect((await api(`/api/orgs/${orgId}/calendar`, { method: "POST", as: owner })).status).toBe(
      201,
    );
  });

  it("leaves out the sample job", async () => {
    const { orgId, userId: as } = await setupTenant("owner");
    await call(`/api/orgs/${orgId}/projects/sample`, { method: "POST", as, expect: 201 });
    const link = await call<Link>(`/api/orgs/${orgId}/calendar`, {
      method: "POST",
      as,
      expect: 201,
    });
    const ics = await (await api(feedPath(link.url))).text();
    expect(ics).not.toContain("BEGIN:VEVENT");
  });
});
