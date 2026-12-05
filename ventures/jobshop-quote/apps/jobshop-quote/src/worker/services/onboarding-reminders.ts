// Getting-started reminders (words: src/shared/onboarding-email.ts; rules: docs/EMAIL.md,
// "Getting-started reminders"). The daily cron (src/worker/index.ts) runs both kinds after the
// quote emails:
//
// - "no-rfq": shops created 3 to 30 days ago with no real RFQ (the sample never counts).
// - "first-send": shops created 5 to 60 days ago with a real RFQ in and no quote sent yet.
//
// Each kind goes at most once per shop: a row in onboarding_emails (primary key org + kind) is
// claimed before the send, so overlapping runs never mail twice, and a send that reached nobody
// deletes its claim so a later run can try. A shop checked and not due is not claimed, so it is
// checked again the next day while it stays inside the window. To the shop's owners only, with a
// confirmed address where sign-in needs one, a safe address, and the member's own switch on
// (`member_notifications.getting_started`, on by default; the checklist card has the switch).
// Each email carries the member's own signed stop link (lib/unsubscribe-token.ts) in the text and
// as RFC 8058 List-Unsubscribe headers, so a mail app's "Unsubscribe" turns it off without a
// sign-in (routes/unsubscribe.ts); no link when AUTH_SECRET is unset (local dev).
// Never throws: a reminder must not stop the cron. Logs ids and counts only.
import {
  FIRST_SEND_AFTER_DAYS,
  FIRST_SEND_UNTIL_DAYS,
  firstSendEmail,
  NO_RFQ_AFTER_DAYS,
  NO_RFQ_UNTIL_DAYS,
  noRfqEmail,
  type OnboardingEmail,
  type OnboardingKind,
  stopLinkLine,
} from "@shared/onboarding-email";
import { and, asc, eq, gte, isNull, lte } from "drizzle-orm";
import type { AppContext } from "../context";
import {
  member,
  memberNotifications,
  onboardingEmails,
  organization,
  rfqs,
  shopSettings,
  user,
} from "../db/schema";
import { unsubscribeQuery, unsubscribeSecret } from "../lib/unsubscribe-token";
import { isSafeEmailAddress } from "../ports/email";
import { requiresEmailVerification } from "./auth/auth";
import { shopGettingStarted } from "./getting-started";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Shops checked per kind per run, oldest first; the rest wait for the next day. */
export const SHOPS_PER_RUN = 300;

const isoDay = (d: Date) => d.toISOString().slice(0, 10);

/** The signed-in member's own setting (on when they never changed it). */
export async function gettingStartedEmailsFor(ctx: AppContext, orgId: string, userId: string) {
  const row = await ctx.db
    .select({ on: memberNotifications.gettingStarted })
    .from(memberNotifications)
    .where(and(eq(memberNotifications.orgId, orgId), eq(memberNotifications.userId, userId)))
    .get();
  return row?.on ?? true;
}

export async function saveGettingStartedEmails(
  ctx: AppContext,
  orgId: string,
  userId: string,
  on: boolean,
) {
  await ctx.db
    .insert(memberNotifications)
    .values({ orgId, userId, gettingStarted: on })
    .onConflictDoUpdate({
      target: [memberNotifications.orgId, memberNotifications.userId],
      set: { gettingStarted: on, updatedAt: ctx.now() },
    });
  ctx.logger.info("onboarding.reminders_changed", { orgId, on });
  return { gettingStarted: on };
}

export interface ReminderStopLinks {
  /** The /unsubscribe page, for people. */
  page: string;
  /** The RFC 8058 one-click POST target, for mail apps. */
  oneClick: string;
}

/** One member's signed stop links for this shop, or null without a signing secret (local dev). */
export async function reminderStopLinks(
  env: { APP_URL: string; AUTH_SECRET?: string | undefined },
  orgId: string,
  userId: string,
): Promise<ReminderStopLinks | null> {
  const secret = unsubscribeSecret(env);
  if (!secret) return null;
  const base = env.APP_URL.replace(/\/+$/, "");
  const q = await unsubscribeQuery(secret, orgId, userId, "onboarding");
  return {
    page: `${base}/unsubscribe?list=onboarding&${q}`,
    oneClick: `${base}/api/unsubscribe/onboarding?${q}`,
  };
}

/** The member's row, when they still belong to the shop. */
async function membership(ctx: AppContext, orgId: string, userId: string) {
  return ctx.db
    .select({ orgName: organization.name, displayName: shopSettings.displayName })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .leftJoin(shopSettings, eq(shopSettings.orgId, member.organizationId))
    .where(and(eq(member.organizationId, orgId), eq(member.userId, userId)))
    .get();
}

/**
 * What a signed stop link shows (routes/unsubscribe.ts): the shop's name and whether the reminders
 * are still on. A member who has left the shop (or a deleted shop) reads as off, with no name.
 */
export async function reminderStopStatus(
  ctx: AppContext,
  orgId: string,
  userId: string,
): Promise<{ shopName: string | null; subscribed: boolean }> {
  const row = await membership(ctx, orgId, userId);
  if (!row) return { shopName: null, subscribed: false };
  return {
    shopName: row.displayName?.trim() || row.orgName,
    subscribed: await gettingStartedEmailsFor(ctx, orgId, userId),
  };
}

/** The signed link's POST: the member's switch off. Nothing to do once they have left the shop. */
export async function stopRemindersByLink(ctx: AppContext, orgId: string, userId: string) {
  if (!(await membership(ctx, orgId, userId))) return;
  await saveGettingStartedEmails(ctx, orgId, userId, false);
}

export interface ReminderRun {
  /** Shops in the age window with no reminder of this kind yet. */
  checked: number;
  sent: number;
  /** Checked but not due: the shop's state does not call for it, or no owner to send it to. */
  notDue: number;
  failed: number;
}

interface Spec {
  kind: OnboardingKind;
  afterDays: number;
  untilDays: number;
  content: (
    ctx: AppContext,
    shop: { orgId: string; shopName: string; daysSinceCreated: number },
  ) => Promise<OnboardingEmail | null>;
}

const SPECS: Spec[] = [
  {
    kind: "no-rfq",
    afterDays: NO_RFQ_AFTER_DAYS,
    untilDays: NO_RFQ_UNTIL_DAYS,
    content: async (ctx, shop) => {
      const gs = await shopGettingStarted(ctx, shop.orgId);
      if (gs.steps.find((s) => s.key === "rfq")?.done) return null;
      const sample = await ctx.db
        .select({ id: rfqs.id })
        .from(rfqs)
        .where(and(eq(rfqs.orgId, shop.orgId), eq(rfqs.isSample, true)))
        .limit(1)
        .get();
      return noRfqEmail(gs, { ...shop, appUrl: ctx.env.APP_URL, hasSample: Boolean(sample) });
    },
  },
  {
    kind: "first-send",
    afterDays: FIRST_SEND_AFTER_DAYS,
    untilDays: FIRST_SEND_UNTIL_DAYS,
    content: async (ctx, shop) =>
      firstSendEmail(await shopGettingStarted(ctx, shop.orgId), {
        ...shop,
        appUrl: ctx.env.APP_URL,
      }),
  },
];

async function claim(ctx: AppContext, orgId: string, kind: OnboardingKind) {
  const rows = await ctx.db
    .insert(onboardingEmails)
    .values({ orgId, kind, sentOn: isoDay(ctx.now()) })
    .onConflictDoNothing()
    .returning({ orgId: onboardingEmails.orgId });
  return rows.length === 1;
}

async function release(ctx: AppContext, orgId: string, kind: OnboardingKind) {
  await ctx.db
    .delete(onboardingEmails)
    .where(and(eq(onboardingEmails.orgId, orgId), eq(onboardingEmails.kind, kind)));
}

/** The shop's owners who would get a reminder. */
async function recipients(ctx: AppContext, orgId: string) {
  const needVerified = requiresEmailVerification(ctx.env);
  const rows = await ctx.db
    .select({
      userId: user.id,
      email: user.email,
      verified: user.emailVerified,
      on: memberNotifications.gettingStarted,
    })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .leftJoin(
      memberNotifications,
      and(
        eq(memberNotifications.orgId, member.organizationId),
        eq(memberNotifications.userId, member.userId),
      ),
    )
    .where(and(eq(member.organizationId, orgId), eq(member.role, "owner")))
    .all();
  return rows.filter(
    (r) => r.on !== false && (!needVerified || r.verified) && isSafeEmailAddress(r.email),
  );
}

async function runKind(ctx: AppContext, spec: Spec, shopsPerRun: number): Promise<ReminderRun> {
  const out: ReminderRun = { checked: 0, sent: 0, notDue: 0, failed: 0 };
  const now = ctx.now();
  try {
    const shops = await ctx.db
      .select({
        orgId: organization.id,
        name: organization.name,
        displayName: shopSettings.displayName,
        createdAt: organization.createdAt,
      })
      .from(organization)
      .leftJoin(shopSettings, eq(shopSettings.orgId, organization.id))
      .leftJoin(
        onboardingEmails,
        and(eq(onboardingEmails.orgId, organization.id), eq(onboardingEmails.kind, spec.kind)),
      )
      .where(
        and(
          isNull(onboardingEmails.orgId),
          lte(organization.createdAt, new Date(now.getTime() - spec.afterDays * DAY_MS)),
          gte(organization.createdAt, new Date(now.getTime() - spec.untilDays * DAY_MS)),
        ),
      )
      .orderBy(asc(organization.createdAt), asc(organization.id))
      .limit(shopsPerRun)
      .all();

    for (const shop of shops) {
      out.checked++;
      try {
        const mail = await spec.content(ctx, {
          orgId: shop.orgId,
          shopName: shop.displayName?.trim() || shop.name,
          daysSinceCreated: (now.getTime() - shop.createdAt.getTime()) / DAY_MS,
        });
        const to = mail ? await recipients(ctx, shop.orgId) : [];
        if (!mail || to.length === 0) {
          out.notDue++;
          continue;
        }
        if (!(await claim(ctx, shop.orgId, spec.kind))) continue; // another run took it
        let delivered = 0;
        for (const r of to) {
          try {
            const stop = await reminderStopLinks(ctx.env, shop.orgId, r.userId);
            await ctx.email.send({
              to: [r.email],
              subject: mail.subject,
              text: stop ? `${mail.text}\n${stopLinkLine(stop.page)}` : mail.text,
              fromName: "Job Shop Quote",
              ...(stop
                ? {
                    headers: {
                      "List-Unsubscribe": `<${stop.oneClick}>`,
                      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                    },
                  }
                : {}),
            });
            delivered++;
          } catch (e) {
            ctx.logger.warn(`onboarding.${spec.kind}_email_failed`, {
              orgId: shop.orgId,
              userId: r.userId,
              error: String(e)
                .replace(/[^\s@<>"']+@[^\s@<>"']+/g, "[address]")
                .slice(0, 300),
            });
          }
        }
        if (delivered === 0) {
          await release(ctx, shop.orgId, spec.kind);
          out.failed++;
        } else {
          out.sent++;
        }
      } catch (e) {
        out.failed++;
        ctx.logger.error(`onboarding.${spec.kind}_failed`, {
          orgId: shop.orgId,
          error: String(e).slice(0, 300),
        });
      }
    }
  } catch (e) {
    ctx.logger.error(`onboarding.${spec.kind}_run_failed`, { error: String(e).slice(0, 300) });
  }
  ctx.logger.info(`onboarding.${spec.kind}_run`, { ...out });
  return out;
}

/** The daily run, both kinds. Never throws; returns counts for the log and tests. */
export async function remindGettingStarted(
  ctx: AppContext,
  opts: { shopsPerRun?: number } = {},
): Promise<Record<OnboardingKind, ReminderRun>> {
  const per = opts.shopsPerRun ?? SHOPS_PER_RUN;
  const [noRfq, firstSend] = SPECS as [Spec, Spec];
  // In order: a shop that just got the no-RFQ email cannot be due for the first-send one the same
  // day (one needs no real RFQ, the other one).
  return {
    "no-rfq": await runKind(ctx, noRfq, per),
    "first-send": await runKind(ctx, firstSend, per),
  };
}
