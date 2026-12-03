// Incident response plan and tests (3.6.1, 3.6.2[c]-[d], 3.6.3): the plan saved and approved only
// when complete, edits returning it to draft, tests with actions, the objectives and the dashboard
// summary, the Markdown downloads, the calendar dates, roles and tenants.
import { describe, expect, it } from "vitest";
import { expectDocx } from "./docx-download";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

const day = (offsetDays: number) =>
  new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10);

const fullPlan = {
  lead: "Dana Ortiz, operations manager",
  deputy: "Sam Lee",
  dibnetReporter: "Dana Ortiz",
  certificateHolder: "Dana Ortiz",
  certificateExpires: day(30),
  internalOfficials: "Owner; general manager",
  externalAuthorities: "DoD via dibnet.dod.mil within 72 hours",
  contacts: [{ role: "MSP", name: "Acme IT", how: "555-0100" }],
  phases: {
    preparation: "Plan printed in the office safe.",
    detection: "MSP alerts and staff call Dana.",
    analysis: "Dana and the MSP decide whether CDI was touched.",
    containment: "Unplug, do not wipe; MSP images the disk.",
    recovery: "Restore from the offline backup.",
    user_response: "Staff stop, call Dana, touch nothing.",
  },
  testIntervalMonths: 12,
};

interface Overview {
  plan: { approvedOn: string | null; approvedBy: string } | null;
  approvalProblems: string[];
  tests: { id: string; actions: { doneOn: string | null }[] }[];
  objectives: { objective: string; met: boolean }[];
  attention: {
    timing: string;
    nextDue: string | null;
    certificate: string;
    planApproved: boolean;
    openActions: number;
  };
}
const overview = (t: Tenant, as = t.userId) =>
  json<Overview>(api(path(t, "/incident-response"), { as }));

describe("incident response plan", () => {
  it("is approved only when complete, and an edit returns it to draft", async () => {
    const t = await setupTenant();
    let o = await overview(t);
    expect(o.plan).toBeNull();
    expect(o.attention).toMatchObject({
      timing: "never",
      certificate: "unnamed",
      planApproved: false,
    });

    await json(
      api(path(t, "/incident-response/plan"), {
        method: "PUT",
        as: t.userId,
        json: { lead: "Dana", phases: { preparation: "x" } },
      }),
    );
    o = await overview(t);
    expect(o.approvalProblems.length).toBeGreaterThan(0);
    const early = await api(path(t, "/incident-response/plan/approve"), {
      method: "POST",
      as: t.userId,
      json: { approvedBy: "Dana" },
    });
    expect(early.status).toBe(400);

    await json(
      api(path(t, "/incident-response/plan"), { method: "PUT", as: t.userId, json: fullPlan }),
    );
    const approved = await json<{ approvedOn: string }>(
      api(path(t, "/incident-response/plan/approve"), {
        method: "POST",
        as: t.userId,
        json: { approvedBy: "Pat Kim, owner" },
      }),
    );
    expect(approved.approvedOn).toBe(day(0));
    o = await overview(t);
    expect(o.attention.planApproved).toBe(true);
    expect(o.attention.certificate).toBe("expiring");
    const met = Object.fromEntries(o.objectives.map((x) => [x.objective, x.met]));
    expect(met["3.6.1[a]"]).toBe(true);
    expect(met["3.6.1[g]"]).toBe(true);
    expect(met["3.6.2[c]"]).toBe(true);
    expect(met["3.6.3[a]"]).toBe(false);

    await json(
      api(path(t, "/incident-response/plan"), {
        method: "PUT",
        as: t.userId,
        json: { deputy: "Robin" },
      }),
    );
    o = await overview(t);
    expect(o.plan?.approvedOn).toBeNull();

    const md = await (await api(path(t, "/incident-response/plan.md"), { as: t.userId })).text();
    expect(md).toContain("# Incident response plan: Acme Machining");
    await expectDocx(
      await api(path(t, "/incident-response/plan.docx"), { as: t.userId }),
      "incident-response-plan.docx",
      ["Incident response plan: Acme Machining", "medium assurance certificate"],
    );
    expect(md).toContain("Draft, not approved");
    expect(md).toContain("medium assurance certificate");
    expect(md).toContain("### User response (3.6.1[g])");
  });

  it("puts the plan's state under 3.6.1-3.6.3 in the Level 2 SSP, without names", async () => {
    const t = await setupTenant();
    const ssp = async () =>
      (await json<{ markdown: string }>(api(path(t, "/ssp?level=2"), { as: t.userId }))).markdown;
    expect(await ssp()).toContain("_No incident response plan or test recorded yet._");
    await json(
      api(path(t, "/incident-response/plan"), { method: "PUT", as: t.userId, json: fullPlan }),
    );
    await json(
      api(path(t, "/incident-response/plan/approve"), {
        method: "POST",
        as: t.userId,
        json: { approvedBy: "Pat Kim, owner" },
      }),
    );
    const md = await ssp();
    expect(md).toContain(`Plan approved on ${day(0)}. Written procedures for 6 of 6 activities`);
    expect(md).toContain(`holder named, expires ${day(30)} (within 60 days)`);
    expect(md).toContain("No test recorded yet.");
    for (const name of ["Dana", "Pat Kim", "Acme IT", "555-0100", "Sam Lee"])
      expect(md).not.toContain(name);
    const level1 = await json<{ markdown: string }>(api(path(t, "/ssp?level=1"), { as: t.userId }));
    expect(level1.markdown).not.toContain("Incidents tab");
  });

  it("rejects unknown phases and bad dates", async () => {
    const t = await setupTenant();
    for (const bad of [
      { phases: { exfiltration: "x" } },
      { certificateExpires: "2026-02-30" },
      { testIntervalMonths: 0 },
    ]) {
      const r = await api(path(t, "/incident-response/plan"), {
        method: "PUT",
        as: t.userId,
        json: bad,
      });
      expect(r.status, JSON.stringify(bad)).toBe(400);
    }
  });
});

describe("incident response tests", () => {
  it("records a tabletop with actions, sets the next due date and goes in the calendar", async () => {
    const t = await setupTenant();
    await json(
      api(path(t, "/incident-response/plan"), { method: "PUT", as: t.userId, json: fullPlan }),
    );
    const future = await api(path(t, "/incident-response/tests"), {
      method: "POST",
      as: t.userId,
      json: { heldOn: day(3), kind: "tabletop", scenario: "Ransomware" },
    });
    expect(future.status).toBe(400);
    const created = await json<{ id: string }>(
      api(path(t, "/incident-response/tests"), {
        method: "POST",
        as: t.userId,
        json: {
          heldOn: day(-10),
          kind: "tabletop",
          scenario: "Ransomware on the CAM PC on a Friday night",
          participants: "Dana, Sam, Acme IT",
          phases: ["detection", "containment"],
          findings: "Nobody knew where the offline backup was.",
          actions: [{ text: "Label the backup drive", owner: "Sam", dueOn: day(20), doneOn: null }],
        },
      }),
      201,
    );
    let o = await overview(t);
    expect(o.attention.timing).toBe("current");
    expect(o.attention.openActions).toBe(1);
    expect(o.objectives.find((x) => x.objective === "3.6.3[a]")?.met).toBe(true);

    const ics = await (await api(path(t, "/affirmations/calendar.ics"), { as: t.userId })).text();
    expect(ics).toContain("SUMMARY:Incident response test due");
    expect(ics).toContain("SUMMARY:DIBNet medium assurance certificate expires");
    expect(ics).toContain("Incident response test action due: 1 action");
    expect(ics).not.toContain("Ransomware");

    const md = await (
      await api(path(t, `/incident-response/tests/${created.id}/record.md`), { as: t.userId })
    ).text();
    expect(md).toContain("Tabletop exercise");
    expect(md).toContain("Detection, Containment");
    await expectDocx(
      await api(path(t, `/incident-response/tests/${created.id}/record.docx`), { as: t.userId }),
      "incident-response-test.docx",
      ["Tabletop exercise", "Detection, Containment"],
    );

    await json(
      api(path(t, `/incident-response/tests/${created.id}`), {
        method: "PATCH",
        as: t.userId,
        json: {
          actions: [
            { text: "Label the backup drive", owner: "Sam", dueOn: day(20), doneOn: day(0) },
          ],
        },
      }),
    );
    o = await overview(t);
    expect(o.attention.openActions).toBe(0);
  });

  it("keeps roles and tenants apart", async () => {
    const t = await setupTenant();
    const other = await setupTenant();
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, viewer.id, "viewer");
    const editor = await createTestUser("Editor");
    await addToOrg(t.orgId, editor.id, "editor");

    const asViewer = await api(path(t, "/incident-response/plan"), {
      method: "PUT",
      as: viewer.id,
      json: { lead: "x" },
    });
    expect(asViewer.status).toBe(403);
    await json(
      api(path(t, "/incident-response/plan"), { method: "PUT", as: editor.id, json: fullPlan }),
    );
    const editorApprove = await api(path(t, "/incident-response/plan/approve"), {
      method: "POST",
      as: editor.id,
      json: { approvedBy: "Ed" },
    });
    expect(editorApprove.status).toBe(403);

    const test = await json<{ id: string }>(
      api(path(t, "/incident-response/tests"), {
        method: "POST",
        as: editor.id,
        json: { heldOn: day(-1), kind: "walkthrough", scenario: "Lost laptop" },
      }),
      201,
    );
    expect(
      (
        await api(path(t, `/incident-response/tests/${test.id}`), {
          method: "DELETE",
          as: editor.id,
        })
      ).status,
    ).toBe(403);
    // Another org's member cannot read or change this org's test.
    expect(
      (
        await api(path(other, `/incident-response/tests/${test.id}/record.md`), {
          as: other.userId,
        })
      ).status,
    ).toBe(404);
    expect((await overview(other)).plan).toBeNull();
    await json(
      api(path(t, `/incident-response/tests/${test.id}`), { method: "DELETE", as: t.userId }),
    );
    expect((await overview(t)).tests).toHaveLength(0);
  });
});
