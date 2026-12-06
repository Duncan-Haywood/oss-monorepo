// The suspect parts report-date email: 14 and 3 days before the day aware + 60, and once after, to
// admins and owners, once per stage, with a signed one-click stop link
// (services/suspect-parts/reminders.ts, routes/unsubscribe.ts).

import { env } from "cloudflare:workers";
import type { SuspectReminderSettings } from "@shared/suspect-reminders";
import { createAppContext } from "@worker/context";
import { suspectPart } from "@worker/db/schema";
import { newId } from "@worker/lib/ids";
import { FakeEmailSender } from "@worker/ports/email";
import { remindSuspectReportsDue } from "@worker/services/suspect-parts/reminders";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

/** Aware 2026-11-01: the notice and GIDEP report are due 2026-12-31. */
async function recordSuspect(t: Tenant, over: Partial<typeof suspectPart.$inferInsert> = {}) {
  const id = newId("cfp");
  await testDb()
    .insert(suspectPart)
    .values({
      id,
      orgId: t.orgId,
      ref: "CF-001",
      awareOn: "2026-11-01",
      item: "6061-T6 bar, 1.5 in",
      supplier: "Metals Direct",
      why: "Heat number does not match the mill cert",
      quarantine: "MRB cage, shelf 2",
      ...over,
    });
  return id;
}

/** One daily run on `day`; returns the mail this run sent to `email`. */
async function runOn(day: string, email: string) {
  const sender = new FakeEmailSender();
  const now = new Date(`${day}T11:23:00Z`);
  const result = await remindSuspectReportsDue(
    createAppContext(env, { now: () => now, email: sender }),
  );
  expect(result.failed).toBe(0);
  return sender.sent.filter((m) => m.to.includes(email));
}

const settingsPath = (t: Tenant) => `/api/orgs/${t.orgId}/suspect-parts/reminders`;

describe("suspect parts report-date email", () => {
  it("emails the owner at 14 days, at 3 days and once after, once each", async () => {
    const t = await setupTenant();
    await recordSuspect(t);
    expect(await runOn("2026-12-16", t.user.email)).toHaveLength(0); // 15 days out
    const first = await runOn("2026-12-17", t.user.email);
    expect(first).toHaveLength(1);
    expect(first[0]?.subject).toBe("Suspect item CF-001: report due in 14 days (Acme Machining)");
    expect(first[0]?.text).toContain("- CF-001: 6061-T6 bar, 1.5 in from Metals Direct");
    expect(first[0]?.text).toContain(
      "Report by 2026-12-31 (in 14 days). Still to send: written notice and GIDEP report.",
    );
    expect(first[0]?.text).toContain("does not report to GIDEP");
    expect(await runOn("2026-12-17", t.user.email)).toHaveLength(0);
    expect(await runOn("2026-12-20", t.user.email)).toHaveLength(0);
    // A missed day still sends the stage on the next run.
    const close = await runOn("2026-12-30", t.user.email);
    expect(close).toHaveLength(1);
    expect(close[0]?.subject).toContain("report due in 1 day");
    const late = await runOn("2027-01-02", t.user.email);
    expect(late).toHaveLength(1);
    expect(late[0]?.subject).toBe(
      "Suspect item CF-001: report date passed 2026-12-31 (Acme Machining)",
    );
    expect(late[0]?.text).toContain("(passed 2 days ago)");
    expect(late[0]?.text).toContain("This is the only email");
    expect(await runOn("2027-01-03", t.user.email)).toHaveLength(0);
  });

  it("names only what is still to send, and skips rows with nothing to send", async () => {
    const t = await setupTenant();
    await recordSuspect(t, { ref: "CF-001", notifiedOn: "2026-11-05" });
    await recordSuspect(t, {
      ref: "CF-002",
      notifiedOn: "2026-11-05",
      noGidepReason: "Prime reports",
    });
    await recordSuspect(t, { ref: "CF-003", authentic: "yes" });
    await recordSuspect(t, {
      ref: "CF-004",
      disposition: "returned",
      authentic: "yes",
      closedOn: "2026-11-20",
    });
    const [mail, ...rest] = await runOn("2026-12-20", t.user.email);
    expect(rest).toHaveLength(0);
    expect(mail?.text).toContain("CF-001");
    expect(mail?.text).toContain("Still to send: GIDEP report.");
    expect(mail?.text).not.toMatch(/CF-00[234]/);
  });

  it("puts several items in one message per member", async () => {
    const t = await setupTenant();
    await recordSuspect(t, { ref: "CF-001" });
    await recordSuspect(t, { ref: "CF-002", awareOn: "2026-10-30" }); // due 2026-12-29
    const mail = await runOn("2026-12-20", t.user.email);
    expect(mail).toHaveLength(1);
    expect(mail[0]?.subject).toBe("2 suspect items due to report soon (Acme Machining)");
    expect(mail[0]?.text.indexOf("CF-002")).toBeLessThan(mail[0]?.text.indexOf("CF-001") ?? 0);
  });

  it("goes to admins and owners who have not turned it off, not editors or viewers", async () => {
    const t = await setupTenant();
    await recordSuspect(t);
    const admin = await createTestUser("Admin");
    const editor = await createTestUser("Editor");
    const optedOut = await createTestUser("Opted out");
    await addToOrg(t.orgId, admin.id, "admin");
    await addToOrg(t.orgId, editor.id, "editor");
    await addToOrg(t.orgId, optedOut.id, "admin");
    const off = await api(settingsPath(t), { method: "PUT", as: optedOut.id, json: { on: false } });
    expect(off.status).toBe(200);
    const sender = new FakeEmailSender();
    const now = new Date("2026-12-17T11:23:00Z");
    await remindSuspectReportsDue(createAppContext(env, { now: () => now, email: sender }));
    const to = sender.sent.flatMap((m) => m.to);
    expect(to).toContain(t.user.email);
    expect(to).toContain(admin.email);
    expect(to).not.toContain(editor.email);
    expect(to).not.toContain(optedOut.email);
    expect(sender.sent.every((m) => m.to.length === 1)).toBe(true);
    const e = (await (
      await api(settingsPath(t), { as: editor.id })
    ).json()) as SuspectReminderSettings;
    expect(e).toMatchObject({ on: true, eligible: false });
  });

  it("stops by its own signed one-click link, which does not stop the other emails", async () => {
    const t = await setupTenant();
    await recordSuspect(t);
    const [mail] = await runOn("2026-12-17", t.user.email);
    const header = mail?.headers?.["List-Unsubscribe"] ?? "";
    expect(mail?.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const oneClick = new URL(header.replace(/^<|>$/g, ""));
    expect(oneClick.pathname).toBe("/api/unsubscribe/suspect-reminders");
    expect(mail?.text).toContain(`/unsubscribe?list=suspect-reminders&${oneClick.search.slice(1)}`);
    const link = `${oneClick.pathname}${oneClick.search}`;
    expect(await (await api(link)).json()).toEqual({ orgName: "Acme Machining", on: true });
    // The same signature is not valid for the affirmation list, nor the other way round.
    const cross = `/api/unsubscribe/affirmation-reminders${oneClick.search}`;
    expect((await api(cross, { method: "POST" })).status).toBe(404);
    const res = await api(link, { method: "POST", body: "List-Unsubscribe=One-Click" });
    expect(await res.json()).toEqual({ orgName: "Acme Machining", on: false });
    expect(await runOn("2026-12-29", t.user.email)).toHaveLength(0);
    const s = (await (
      await api(settingsPath(t), { as: t.userId })
    ).json()) as SuspectReminderSettings;
    expect(s.on).toBe(false);
    const aff = await api(`/api/orgs/${t.orgId}/affirmations/reminders`, { as: t.userId });
    expect(((await aff.json()) as { on: boolean }).on).toBe(true);
  });

  it("keeps each member's setting to their own org, and a deleted row stops its email", async () => {
    const t = await setupTenant();
    const stranger = await setupTenant();
    expect((await api(settingsPath(t), { as: stranger.userId })).status).toBe(404);
    const id = await recordSuspect(t);
    await testDb().delete(suspectPart).where(eq(suspectPart.id, id));
    expect(await runOn("2026-12-17", t.user.email)).toHaveLength(0);
  });
});
