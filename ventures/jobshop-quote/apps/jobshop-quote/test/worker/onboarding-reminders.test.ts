// The getting-started reminders (services/onboarding-reminders.ts): each kind once per shop, only
// inside its age window, only when the shop's checklist calls for it, only to owners who have the
// switch on and a confirmed address, never repeated by an overlapping or later run.
import { env } from "cloudflare:workers";
import type { GettingStartedEmailsDto, QuoteDetailDto } from "@shared/api";
import { createAppContext, testFakes } from "@worker/context";
import {
  member,
  memberNotifications,
  onboardingEmails,
  organization,
  quotes,
  user,
} from "@worker/db/schema";
import type { Env } from "@worker/env";
import { signUnsubscribe } from "@worker/lib/unsubscribe-token";
import { requiresEmailVerification } from "@worker/services/auth/auth";
import { remindGettingStarted } from "@worker/services/onboarding-reminders";
import { and, eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { addMember, api, json, seedRateCard, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const DAY = 24 * 60 * 60 * 1000;
// Far in the future, so shops other tests made (created "now") are never inside any window.
const NOW = new Date("2041-03-01T11:17:00Z");

async function shopAged(days: number) {
  const t = await setupTenant();
  await testDb()
    .update(organization)
    .set({ createdAt: new Date(NOW.getTime() - days * DAY) })
    .where(eq(organization.id, t.orgId));
  return t;
}

const run = (now = NOW) =>
  remindGettingStarted(createAppContext(env as unknown as Env, { now: () => now }));
const mailTo = (userId: string) =>
  testFakes.email.sent.filter((m) => m.to.includes(`${userId}@example.test`));

const realRfq = (t: Tenant) =>
  json<{ id: string }>(
    api(t.path("/rfqs"), {
      method: "POST",
      as: t.userId,
      json: { subject: "Brackets for Acme", bodyText: "Please quote 25 pcs of BR-1." },
    }),
    201,
  );

beforeEach(() => {
  testFakes.email.sent.length = 0;
});

describe("getting-started reminders", () => {
  it("sends the no-RFQ reminder once to the owner of a shop 3+ days old with no real RFQ", async () => {
    const t = await shopAged(4);
    const est = await addMember(t.orgId, "estimator");
    await run();
    const mine = mailTo(t.userId);
    expect(mine).toHaveLength(1);
    expect(mine[0]?.subject).toBe("Bring your first RFQ into Job Shop Quote (Test Shop)");
    expect(mine[0]?.text).toContain(`/app/${t.orgId}/rfqs`);
    // Estimators are not owners: no reminder.
    expect(mailTo(est)).toHaveLength(0);
    // Never twice, same day or later.
    await run();
    await run(new Date(NOW.getTime() + 2 * DAY));
    expect(mailTo(t.userId)).toHaveLength(1);
  });

  it("waits for day 3 and stops after day 30", async () => {
    const young = await shopAged(2);
    const old = await shopAged(31);
    await run();
    expect(mailTo(young.userId)).toHaveLength(0);
    expect(mailTo(old.userId)).toHaveLength(0);
    // Not claimed while not due, so the young shop gets it once it is old enough.
    await run(new Date(NOW.getTime() + 1.5 * DAY));
    expect(mailTo(young.userId)).toHaveLength(1);
  });

  it("sends the first-send reminder when an RFQ is in but no quote has left the shop", async () => {
    const t = await shopAged(6);
    await seedRateCard(t);
    const rfq = await realRfq(t);
    const r = await run();
    expect(r["no-rfq"].sent).toBe(0);
    const mine = mailTo(t.userId);
    expect(mine).toHaveLength(1);
    expect(mine[0]?.subject).toBe("Your first quote from Test Shop is one step closer");
    expect(mine[0]?.text).toContain("Next: Price it into a quote.");
    expect(mine[0]?.text).toContain(`/app/${t.orgId}/rfqs/${rfq.id}`);
    await run(new Date(NOW.getTime() + DAY));
    expect(mailTo(t.userId)).toHaveLength(1);
  });

  it("sends nothing once a quote is sent", async () => {
    const t = await shopAged(6);
    await seedRateCard(t);
    await realRfq(t);
    const q = await json<QuoteDetailDto>(
      api(t.path("/quotes"), { method: "POST", as: t.userId, json: { customerCompany: "Acme" } }),
      201,
    );
    await testDb().update(quotes).set({ status: "sent" }).where(eq(quotes.id, q.id));
    await run();
    expect(mailTo(t.userId)).toHaveLength(0);
  });

  it("respects the owner's switch, and skips an unconfirmed address where sign-in needs one", async () => {
    const t = await shopAged(4);
    const before = await json<GettingStartedEmailsDto>(
      api(t.path("/notifications/getting-started"), { as: t.userId }),
    );
    expect(before).toEqual({ gettingStarted: true, sentToRole: true });
    const off = await json<GettingStartedEmailsDto>(
      api(t.path("/notifications/getting-started"), {
        method: "PUT",
        as: t.userId,
        json: { gettingStarted: false },
      }),
    );
    expect(off.gettingStarted).toBe(false);
    const r = await run();
    expect(mailTo(t.userId)).toHaveLength(0);
    expect(r["no-rfq"].notDue).toBeGreaterThanOrEqual(1);
    // Not claimed: turning it back on lets the next run send it.
    const claimed = await testDb()
      .select()
      .from(onboardingEmails)
      .where(eq(onboardingEmails.orgId, t.orgId));
    expect(claimed).toHaveLength(0);
    await api(t.path("/notifications/getting-started"), {
      method: "PUT",
      as: t.userId,
      json: { gettingStarted: true },
    });
    await run();
    expect(mailTo(t.userId)).toHaveLength(1);

    const u = await shopAged(4);
    await testDb().update(user).set({ emailVerified: false }).where(eq(user.id, u.userId));
    // Where sign-in needs a confirmed address, an unconfirmed owner is never mailed.
    await run();
    expect(mailTo(u.userId)).toHaveLength(requiresEmailVerification(env as unknown as Env) ? 0 : 1);
  });

  it("tells a non-owner they are not sent the reminders", async () => {
    const t = await shopAged(4);
    const est = await addMember(t.orgId, "estimator");
    const s = await json<GettingStartedEmailsDto>(
      api(t.path("/notifications/getting-started"), { as: est }),
    );
    expect(s.sentToRole).toBe(false);
  });

  it("releases the claim when every send fails, so a later run tries again", async () => {
    const t = await shopAged(4);
    const failing = createAppContext(env as unknown as Env, {
      now: () => NOW,
      email: {
        delivers: true,
        send: async () => {
          throw new Error("provider down");
        },
      },
    });
    const r = await remindGettingStarted(failing);
    expect(r["no-rfq"].failed).toBeGreaterThanOrEqual(1);
    const rows = await testDb()
      .select()
      .from(onboardingEmails)
      .where(and(eq(onboardingEmails.orgId, t.orgId), eq(onboardingEmails.kind, "no-rfq")));
    expect(rows).toHaveLength(0);
    await run();
    expect(mailTo(t.userId)).toHaveLength(1);
  });

  describe("one-click stop link", () => {
    const secret = (env as unknown as Env).AUTH_SECRET as string;
    const stopPath = (raw: string) => {
      const u = new URL(raw);
      return `${u.pathname}${u.search}`;
    };

    it("puts the member's own signed link in the text and the RFC 8058 headers", async () => {
      const t = await shopAged(4);
      await run();
      const [mail] = mailTo(t.userId);
      expect(mail?.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
      const header = mail?.headers?.["List-Unsubscribe"] ?? "";
      expect(header).toMatch(/^<https?:\/\/.+\/api\/unsubscribe\/onboarding\?o=.+>$/);
      const oneClick = new URL(header.slice(1, -1));
      expect(oneClick.searchParams.get("o")).toBe(t.orgId);
      expect(oneClick.searchParams.get("u")).toBe(t.userId);
      expect(oneClick.searchParams.get("t")).toBe(
        await signUnsubscribe(secret, t.orgId, t.userId, "onboarding"),
      );
      expect(mail?.text).toContain(
        `/unsubscribe?list=onboarding&${oneClick.searchParams.toString()}`,
      );
    });

    it("GET only reads; a mail app's one-click POST turns the member's switch off", async () => {
      const t = await shopAged(4);
      await run();
      const header = mailTo(t.userId)[0]?.headers?.["List-Unsubscribe"] ?? "";
      const path = stopPath(header.slice(1, -1));
      const before = await json<{ shopName: string; subscribed: boolean }>(api(path));
      expect(before).toEqual({ shopName: "Test Shop", subscribed: true });
      // GET twice (mail scanners, link previews) changes nothing.
      await json(api(path));
      expect(
        (
          await json<GettingStartedEmailsDto>(
            api(t.path("/notifications/getting-started"), { as: t.userId }),
          )
        ).gettingStarted,
      ).toBe(true);
      // RFC 8058: form body, no cookie, no Origin.
      const after = await json<{ subscribed: boolean }>(
        api(path, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: "List-Unsubscribe=One-Click",
        }),
      );
      expect(after.subscribed).toBe(false);
      const s = await json<GettingStartedEmailsDto>(
        api(t.path("/notifications/getting-started"), { as: t.userId }),
      );
      expect(s.gettingStarted).toBe(false);
      // The next reminder (first-send) is not mailed to them.
      await seedRateCard(t);
      await realRfq(t);
      await run(new Date(NOW.getTime() + 2 * DAY));
      expect(mailTo(t.userId)).toHaveLength(1);
    });

    it("answers 404 to a bad, swapped or partial link and changes nothing", async () => {
      const a = await shopAged(4);
      const b = await shopAged(4);
      const ta = await signUnsubscribe(secret, a.orgId, a.userId, "onboarding");
      const q = (o: string, u: string, tok: string) =>
        `/api/unsubscribe/onboarding?${new URLSearchParams({ o, u, t: tok })}`;
      for (const path of [
        q(a.orgId, b.userId, ta),
        q(b.orgId, a.userId, ta),
        q(a.orgId, a.userId, `${ta.slice(0, -2)}AA`),
        `/api/unsubscribe/onboarding?o=${a.orgId}&u=${a.userId}`,
        "/api/unsubscribe/digest",
      ]) {
        expect((await api(path, { method: "POST" })).status).toBe(404);
      }
      const s = await json<GettingStartedEmailsDto>(
        api(a.path("/notifications/getting-started"), { as: a.userId }),
      );
      expect(s.gettingStarted).toBe(true);
      // A cross-site browser POST is still refused by the Origin check.
      const cross = await api(q(a.orgId, a.userId, ta), {
        method: "POST",
        headers: { Origin: "https://evil.example" },
      });
      expect(cross.status).toBe(403);
    });

    it("does nothing for a member who has left the shop", async () => {
      const t = await shopAged(4);
      const est = await addMember(t.orgId, "estimator");
      const tok = await signUnsubscribe(secret, t.orgId, est, "onboarding");
      await testDb().delete(member).where(eq(member.userId, est));
      const path = `/api/unsubscribe/onboarding?${new URLSearchParams({ o: t.orgId, u: est, t: tok })}`;
      const r = await json<{ shopName: string | null; subscribed: boolean }>(
        api(path, { method: "POST" }),
      );
      expect(r).toEqual({ shopName: null, subscribed: false });
      const rows = await testDb()
        .select()
        .from(memberNotifications)
        .where(eq(memberNotifications.userId, est));
      expect(rows).toHaveLength(0);
    });
  });
});
