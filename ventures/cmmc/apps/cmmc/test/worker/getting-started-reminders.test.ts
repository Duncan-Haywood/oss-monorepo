// The getting-started reminder emails: "start" 3 to 30 days after sign-up while nothing is assessed,
// "next-step" 7 to 60 days after once something is, each once per organization, to owners only,
// with a signed one-click stop link (services/getting-started/reminders.ts, routes/unsubscribe.ts).

import { env } from "cloudflare:workers";
import type { GettingStartedEmailSettings } from "@shared/onboarding-email";
import { createAppContext } from "@worker/context";
import { controlRecord, organization, user } from "@worker/db/schema";
import { newId } from "@worker/lib/ids";
import { FakeEmailSender } from "@worker/ports/email";
import { remindGettingStarted } from "@worker/services/getting-started/reminders";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;

const CREATED = "2026-06-01T09:00:00Z";

/** A free-plan (Level 1) shop created on CREATED. */
async function newShop(name = "Acme Machining"): Promise<Tenant> {
  const t = await setupTenant("owner", name, null);
  await testDb()
    .update(organization)
    .set({ createdAt: new Date(CREATED) })
    .where(eq(organization.id, t.orgId));
  return t;
}

async function assess(t: Tenant, controlId = "AC.L1-b.1.i") {
  await testDb()
    .insert(controlRecord)
    .values({ id: newId("ctl"), orgId: t.orgId, controlId, status: "implemented" });
}

/** One daily run on `day`; returns the mail this run sent to `email`. */
async function runOn(day: string, email: string, sender = new FakeEmailSender()) {
  const now = new Date(`${day}T11:23:00Z`);
  const result = await remindGettingStarted(
    createAppContext(env, { now: () => now, email: sender }),
  );
  expect(result.start.failed + result["next-step"].failed).toBe(0);
  return sender.sent.filter((m) => m.to.includes(email));
}

const settingsPath = (t: Tenant) => `/api/orgs/${t.orgId}/getting-started/emails`;

describe("getting-started reminder emails", () => {
  it("sends the start email once, from day 3, while nothing is assessed", async () => {
    const t = await newShop();
    expect(await runOn("2026-06-03", t.user.email)).toHaveLength(0); // 2 days old
    const [mail, ...rest] = await runOn("2026-06-04", t.user.email);
    expect(rest).toHaveLength(0);
    expect(mail?.subject).toBe("Start the Level 1 self-assessment (Acme Machining)");
    expect(mail?.text).toContain("None of the\n15 Level 1 requirements has been assessed yet");
    expect(mail?.text).toContain("/?tab=controls");
    expect(mail?.fromName).toBe("CMMC Workspace");
    expect(await runOn("2026-06-05", t.user.email)).toHaveLength(0);
  });

  it("sends no start email past day 30, and none to a shop that has begun", async () => {
    const late = await newShop();
    expect(await runOn("2026-07-02", late.user.email)).toHaveLength(0);
    const begun = await newShop();
    await assess(begun);
    expect(await runOn("2026-06-04", begun.user.email)).toHaveLength(0);
  });

  it("sends the next-step email once, from day 7, naming the next open step", async () => {
    const t = await newShop();
    await assess(t);
    expect(await runOn("2026-06-07", t.user.email)).toHaveLength(0); // 6 days old
    const [mail] = await runOn("2026-06-08", t.user.email);
    expect(mail?.subject).toBe(
      "Next for Acme Machining in CMMC Workspace: Assess every Level 1 requirement",
    );
    expect(mail?.text).toContain("1 of the\n15 Level 1 requirements are assessed so far");
    expect(mail?.text).toContain("Next: Assess every Level 1 requirement. 1 of 15 assessed.");
    expect(mail?.text).toContain("This is the last getting-started reminder");
    expect(await runOn("2026-06-20", t.user.email)).toHaveLength(0);
  });

  it("goes to owners who have not turned it off, never to a sample or other roles", async () => {
    const t = await newShop();
    const owner2 = await createTestUser("Second owner");
    const admin = await createTestUser("Admin");
    await addToOrg(t.orgId, owner2.id, "owner");
    await addToOrg(t.orgId, admin.id, "admin");
    const off = await api(settingsPath(t), { method: "PUT", as: owner2.id, json: { on: false } });
    expect(off.status).toBe(200);
    const sender = new FakeEmailSender();
    await runOn("2026-06-04", t.user.email, sender);
    const to = sender.sent.flatMap((m) => m.to);
    expect(to).toContain(t.user.email);
    expect(to).not.toContain(owner2.email);
    expect(to).not.toContain(admin.email);
    expect(sender.sent.every((m) => m.to.length === 1)).toBe(true);

    const sample = await newShop("Sample shop (made-up data)");
    await testDb()
      .update(organization)
      .set({ metadata: '{"sample":true}' })
      .where(eq(organization.id, sample.orgId));
    expect(await runOn("2026-06-04", sample.user.email)).toHaveLength(0);
  });

  it("releases the claim when no owner could be reached, so a later run tries again", async () => {
    const t = await newShop();
    const failing = new FakeEmailSender();
    failing.send = async () => {
      throw new Error(`refused for ${t.user.email}`);
    };
    const now = new Date("2026-06-04T11:23:00Z");
    const r = await remindGettingStarted(createAppContext(env, { now: () => now, email: failing }));
    expect(r.start.failed).toBeGreaterThan(0);
    expect(await runOn("2026-06-05", t.user.email)).toHaveLength(1);
  });

  it("stops by the signed one-click link, which does not work for the other email", async () => {
    const t = await newShop();
    const [mail] = await runOn("2026-06-04", t.user.email);
    expect(mail?.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    const oneClick = new URL((mail?.headers?.["List-Unsubscribe"] ?? "").replace(/^<|>$/g, ""));
    expect(oneClick.pathname).toBe("/api/unsubscribe/getting-started");
    expect(mail?.text).toContain(`/unsubscribe?list=getting-started&${oneClick.search.slice(1)}`);
    const link = `${oneClick.pathname}${oneClick.search}`;

    expect(await (await api(link)).json()).toEqual({ orgName: "Acme Machining", on: true });
    // Signed for this list only: the affirmation reminders' endpoint refuses it.
    const cross = `/api/unsubscribe/affirmation-reminders${oneClick.search}`;
    expect((await api(cross, { method: "POST" })).status).toBe(404);
    const other = await newShop();
    expect((await api(link.replace(t.orgId, other.orgId), { method: "POST" })).status).toBe(404);

    const res = await api(link, { method: "POST", body: "List-Unsubscribe=One-Click" });
    expect(await res.json()).toEqual({ orgName: "Acme Machining", on: false });
    await assess(t);
    expect(await runOn("2026-06-08", t.user.email)).toHaveLength(0);

    const s = (await (
      await api(settingsPath(t), { as: t.userId })
    ).json()) as GettingStartedEmailSettings;
    expect(s).toMatchObject({ on: false, eligible: true });
  });

  it("keeps the switch to the member's own org, and tells non-owners they are not on it", async () => {
    const t = await newShop();
    const stranger = await newShop();
    expect((await api(settingsPath(t), { as: stranger.userId })).status).toBe(404);
    const put = await api(settingsPath(t), {
      method: "PUT",
      as: stranger.userId,
      json: { on: false },
    });
    expect(put.status).toBe(404);
    const editor = await createTestUser("Editor");
    await addToOrg(t.orgId, editor.id, "editor");
    const s = (await (
      await api(settingsPath(t), { as: editor.id })
    ).json()) as GettingStartedEmailSettings;
    expect(s).toMatchObject({ on: true, eligible: false });
  });

  it("skips an address that is not one safe address", async () => {
    const t = await newShop();
    const bad = `bad address ${t.userId}@example.test`;
    await testDb().update(user).set({ email: bad }).where(eq(user.id, t.userId));
    expect(await runOn("2026-06-04", bad)).toHaveLength(0);
  });
});
