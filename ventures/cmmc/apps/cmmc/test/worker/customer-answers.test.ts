// Answers to a prime's CMMC supplier questionnaire, read from the workspace's own records.
import type { CustomerAnswers } from "@shared/customer-answers";
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}

type Answers = CustomerAnswers & { orgName: string };
const answers = (t: Tenant, as = t.userId) =>
  json<Answers>(api(path(t, "/customer-answers"), { as }));
const byKey = (a: Answers) => Object.fromEntries(a.answers.map((x) => [x.key, x]));

describe("customer answers", () => {
  it("says not recorded on a new workspace", async () => {
    const t = await setupTenant();
    const a = byKey(await answers(t));
    expect(a.status?.state).toBe("not_recorded");
    expect(a.flowdown?.answer).toBe("No subcontractors or suppliers recorded.");
    expect(a.incident?.answer).toBe("No incident response plan recorded.");
  });

  it("reads the profile, affirmation, providers, incident plan and suppliers", async () => {
    const t = await setupTenant();
    const ok = (r: Promise<Response>, status = 200) =>
      r.then((res) => expect(res.status).toBe(status));
    await ok(
      api(path(t, "/profile"), {
        method: "PATCH",
        as: t.userId,
        json: { legalName: "Acme Precision LLC", cageCode: "1ABC2" },
      }),
    );
    await ok(
      api(path(t, "/affirmations"), {
        method: "POST",
        as: t.userId,
        json: {
          level: 2,
          kind: "assessment",
          cmmcStatus: "final",
          cmmcStatusDate: daysAgo(30),
          affirmedOn: daysAgo(28),
          officialName: "J. Smith",
          officialTitle: "President",
          officialContact: "jsmith@example.test",
          sprsScore: 104,
        },
      }),
      201,
    );
    await ok(
      api(path(t, "/service-providers"), {
        method: "POST",
        as: t.userId,
        json: {
          name: "Microsoft 365 GCC High",
          data: "cui",
          isCsp: true,
          services: "Email and file storage",
          fedrampBasis: "FedRAMP High authorization",
        },
      }),
      201,
    );
    await ok(
      api(path(t, "/incident-response/plan"), {
        method: "PUT",
        as: t.userId,
        json: { lead: "Dana", dibnetReporter: "Dana", certificateHolder: "Dana" },
      }),
    );
    await ok(
      api(path(t, "/suppliers"), {
        method: "POST",
        as: t.userId,
        json: { name: "Acme Anodizing", infoFlowed: "cui", clauseFlowedDown: false },
      }),
      201,
    );

    const a = byKey(await answers(t));
    expect(a.company).toMatchObject({
      answer: "Acme Precision LLC, CAGE 1ABC2",
      state: "answered",
    });
    expect(a.status?.answer).toContain(`Final Level 2 (Self), CMMC Status Date ${daysAgo(30)}`);
    expect(a.affirmation?.answer).toBe(`${daysAgo(28)}, by J. Smith, President.`);
    // No SSP recorded, so the workspace cannot score: the SPRS figure is shown and flagged.
    expect(a.score?.answer).toContain("104 out of 110");
    expect(a.score?.state).toBe("attention");
    expect(a.cloud?.answer).toBe("Microsoft 365 GCC High: FedRAMP High authorization");
    expect(a.incident?.answer).toContain("drafted, not approved");
    expect(a.incident?.answer).toContain("expiry not recorded");
    expect(a.flowdown?.answer).toContain("1 supplier receives FCI or CUI");
    expect(a.flowdown?.state).toBe("attention");

    const csv = await api(path(t, "/customer-answers.csv"), { as: t.userId });
    expect(csv.status).toBe(200);
    expect(csv.headers.get("content-type")).toContain("text/csv");
    expect(csv.headers.get("cache-control")).toBe("private, no-store");
    expect(await csv.text()).toContain("Acme Precision LLC, CAGE 1ABC2");

    const docx = await api(path(t, "/customer-answers.docx"), { as: t.userId });
    expect(docx.status).toBe(200);
    expect(docx.headers.get("content-disposition")).toContain("cmmc-supplier-answers.docx");
    const bytes = new Uint8Array(await docx.arrayBuffer());
    expect(String.fromCharCode(bytes[0] ?? 0, bytes[1] ?? 0)).toBe("PK");
  });

  it("is readable by a viewer and refused to another organization", async () => {
    const a = await setupTenant();
    const b = await setupTenant();
    const viewer = await createTestUser();
    await addToOrg(a.orgId, viewer.id, "viewer");
    expect((await api(path(a, "/customer-answers"), { as: viewer.id })).status).toBe(200);
    for (const p of ["/customer-answers", "/customer-answers.csv", "/customer-answers.docx"])
      expect((await api(path(a, p), { as: b.userId })).status).toBe(404);
  });
});
