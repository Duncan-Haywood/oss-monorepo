// Getting-started reminders (words: src/shared/onboarding-email.ts; rules: docs/EMAIL.md,
// "Getting-started reminders"). The daily cron (src/worker/index.ts) runs both kinds after the
// affirmation reminders:
//
// - "start": organizations created 3 to 30 days ago with no requirement assessed.
// - "next-step": organizations created 7 to 60 days ago with at least one requirement assessed and
//   the dashboard checklist not finished.
//
// Each kind goes at most once per organization: a row in onboarding_email_sent (primary key org +
// kind) is claimed before the send, so overlapping runs never mail twice, and a send that reached
// nobody deletes its claim so a later run can try. An organization checked and not due is not
// claimed, so it is checked again the next day while it stays inside the window. Sample workspaces
// never get one. To the organization's owners only, with a confirmed address where sign-in needs
// one, a safe address, and the member's own switch on (`member_notifications.getting_started`, on
// by default; the checklist card has the switch). Each email carries the member's own signed stop
// link in the text and as RFC 8058 List-Unsubscribe headers (lib/unsubscribe-token.ts,
// routes/unsubscribe.ts); no link when AUTH_SECRET is unset (local dev).
// Never throws: a reminder must not stop the cron. Logs ids and counts only.

import { type GettingStartedResponse, gettingStarted } from "@shared/getting-started";
import {
  type GettingStartedEmailSettings,
  NEXT_STEP_AFTER_DAYS,
  NEXT_STEP_UNTIL_DAYS,
  nextStepEmail,
  type OnboardingEmail,
  type OnboardingKind,
  type OnboardingOpts,
  START_AFTER_DAYS,
  START_UNTIL_DAYS,
  startEmail,
  stopLinkLine,
} from "@shared/onboarding-email";
import { and, asc, eq, gte, isNull, lte } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  member,
  memberNotifications,
  onboardingEmailSent,
  organization,
  user,
} from "../../db/schema";
import type { Env } from "../../env";
import { unsubscribeQuery, unsubscribeSecret } from "../../lib/unsubscribe-token";
import { isSafeEmailAddress } from "../../ports/email";
import { requiresEmailVerification } from "../auth/auth";
import { notSampleOrg } from "../orgs/sample";
import { gettingStartedInput } from ".";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Organizations checked per kind per run, oldest first; the rest wait for the next day. */
export const ORGS_PER_RUN = 300;

const redact = (e: unknown) =>
  String(e)
    .replace(/[^\s@<>"']+@[^\s@<>"']+/g, "[address]")
    .slice(0, 300);

async function settingFor(ctx: AppContext, orgId: string, userId: string): Promise<boolean> {
  const row = await ctx.db
    .select({ on: memberNotifications.gettingStarted })
    .from(memberNotifications)
    .where(and(eq(memberNotifications.orgId, orgId), eq(memberNotifications.userId, userId)))
    .get();
  return row?.on ?? true;
}

async function saveSetting(ctx: AppContext, orgId: string, userId: string, on: boolean) {
  await ctx.db
    .insert(memberNotifications)
    .values({ orgId, userId, gettingStarted: on })
    .onConflictDoUpdate({
      target: [memberNotifications.orgId, memberNotifications.userId],
      set: { gettingStarted: on, updatedAt: ctx.now() },
    });
}

/** The signed-in member's own switch, for the dashboard checklist. */
export async function gettingStartedEmailSettings(
  ctx: AppContext,
  orgId: string,
  userId: string,
  role: string,
): Promise<GettingStartedEmailSettings> {
  return {
    on: await settingFor(ctx, orgId, userId),
    eligible: role === "owner",
    delivers: ctx.email.delivers,
  };
}

export async function saveGettingStartedEmailSettings(
  ctx: AppContext,
  orgId: string,
  userId: string,
  role: string,
  on: boolean,
): Promise<GettingStartedEmailSettings> {
  await saveSetting(ctx, orgId, userId, on);
  ctx.logger.info("onboarding.reminders_changed", { orgId, on });
  return gettingStartedEmailSettings(ctx, orgId, userId, role);
}

/** One member's signed stop links, or null without a signing secret (local dev). */
export async function gettingStartedStopLinks(
  env: Pick<Env, "APP_URL" | "AUTH_SECRET">,
  orgId: string,
  userId: string,
): Promise<{ page: string; oneClick: string } | null> {
  const secret = unsubscribeSecret(env);
  if (!secret) return null;
  const q = await unsubscribeQuery(secret, orgId, userId, "getting_started");
  const base = env.APP_URL.replace(/\/+$/, "");
  return {
    page: `${base}/unsubscribe?list=getting-started&${q}`,
    oneClick: `${base}/api/unsubscribe/getting-started?${q}`,
  };
}

async function membership(ctx: AppContext, orgId: string, userId: string) {
  return ctx.db
    .select({ orgName: organization.name })
    .from(member)
    .innerJoin(organization, eq(organization.id, member.organizationId))
    .where(and(eq(member.organizationId, orgId), eq(member.userId, userId)))
    .get();
}

/**
 * What a signed stop link shows: the organization and whether the reminders are on. A member who
 * has left (or a deleted organization) reads as off, with no name. Changes nothing.
 */
export async function gettingStartedStopStatus(
  ctx: AppContext,
  orgId: string,
  userId: string,
): Promise<{ orgName: string | null; on: boolean }> {
  const row = await membership(ctx, orgId, userId);
  if (!row) return { orgName: null, on: false };
  return { orgName: row.orgName, on: await settingFor(ctx, orgId, userId) };
}

/** The signed link's POST: this member's switch off. Nothing to do once they have left. */
export async function stopGettingStartedByLink(ctx: AppContext, orgId: string, userId: string) {
  if (await membership(ctx, orgId, userId)) await saveSetting(ctx, orgId, userId, false);
  ctx.logger.info("onboarding.reminders_unsubscribed", { orgId });
}

export interface ReminderRun {
  /** Organizations in the age window with no reminder of this kind yet. */
  checked: number;
  sent: number;
  /** Checked but not due: the checklist does not call for it, or no owner to send it to. */
  notDue: number;
  failed: number;
}

interface Spec {
  kind: OnboardingKind;
  afterDays: number;
  untilDays: number;
  build: (gs: GettingStartedResponse, o: OnboardingOpts) => OnboardingEmail | null;
}

const SPECS: readonly [Spec, Spec] = [
  { kind: "start", afterDays: START_AFTER_DAYS, untilDays: START_UNTIL_DAYS, build: startEmail },
  {
    kind: "next-step",
    afterDays: NEXT_STEP_AFTER_DAYS,
    untilDays: NEXT_STEP_UNTIL_DAYS,
    build: nextStepEmail,
  },
];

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

async function claim(ctx: AppContext, orgId: string, kind: OnboardingKind): Promise<boolean> {
  const rows = await ctx.db
    .insert(onboardingEmailSent)
    .values({ orgId, kind, sentAt: ctx.now() })
    .onConflictDoNothing()
    .returning({ orgId: onboardingEmailSent.orgId });
  return rows.length > 0;
}

async function release(ctx: AppContext, orgId: string, kind: OnboardingKind) {
  await ctx.db
    .delete(onboardingEmailSent)
    .where(and(eq(onboardingEmailSent.orgId, orgId), eq(onboardingEmailSent.kind, kind)));
}

/** The email for one organization now, or null when it is not due. Exported for tests. */
export async function onboardingEmailFor(
  ctx: AppContext,
  kind: OnboardingKind,
  org: { orgId: string; orgName: string; daysSinceCreated: number },
): Promise<OnboardingEmail | null> {
  const spec = SPECS.find((s) => s.kind === kind);
  if (!spec) return null;
  const input = await gettingStartedInput(ctx, org.orgId);
  return spec.build(gettingStarted(input), {
    appUrl: ctx.env.APP_URL,
    orgName: org.orgName,
    daysSinceCreated: org.daysSinceCreated,
    assessed: input.assessed,
    requirements: input.total,
  });
}

async function runKind(ctx: AppContext, spec: Spec, perRun: number): Promise<ReminderRun> {
  const out: ReminderRun = { checked: 0, sent: 0, notDue: 0, failed: 0 };
  const now = ctx.now();
  try {
    const orgs = await ctx.db
      .select({
        orgId: organization.id,
        name: organization.name,
        createdAt: organization.createdAt,
      })
      .from(organization)
      .leftJoin(
        onboardingEmailSent,
        and(
          eq(onboardingEmailSent.orgId, organization.id),
          eq(onboardingEmailSent.kind, spec.kind),
        ),
      )
      .where(
        and(
          isNull(onboardingEmailSent.orgId),
          notSampleOrg(),
          lte(organization.createdAt, new Date(now.getTime() - spec.afterDays * DAY_MS)),
          gte(organization.createdAt, new Date(now.getTime() - spec.untilDays * DAY_MS)),
        ),
      )
      .orderBy(asc(organization.createdAt), asc(organization.id))
      .limit(perRun)
      .all();

    for (const org of orgs) {
      out.checked++;
      try {
        const mail = await onboardingEmailFor(ctx, spec.kind, {
          orgId: org.orgId,
          orgName: org.name,
          daysSinceCreated: (now.getTime() - org.createdAt.getTime()) / DAY_MS,
        });
        const to = mail ? await recipients(ctx, org.orgId) : [];
        if (!mail || to.length === 0) {
          out.notDue++;
          continue;
        }
        if (!(await claim(ctx, org.orgId, spec.kind))) continue; // another run took it
        let delivered = 0;
        for (const r of to) {
          try {
            const stop = await gettingStartedStopLinks(ctx.env, org.orgId, r.userId);
            await ctx.email.send({
              to: [r.email],
              subject: mail.subject,
              text: stop ? `${mail.text}\n${stopLinkLine(stop.page)}` : mail.text,
              fromName: "CMMC Workspace",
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
              orgId: org.orgId,
              userId: r.userId,
              error: redact(e),
            });
          }
        }
        if (delivered === 0) {
          await release(ctx, org.orgId, spec.kind);
          out.failed++;
        } else {
          out.sent++;
        }
      } catch (e) {
        out.failed++;
        ctx.logger.error(`onboarding.${spec.kind}_failed`, { orgId: org.orgId, error: redact(e) });
      }
    }
  } catch (e) {
    ctx.logger.error(`onboarding.${spec.kind}_run_failed`, { error: redact(e) });
  }
  ctx.logger.info(`onboarding.${spec.kind}_run`, { ...out });
  return out;
}

/** The daily run, both kinds. Never throws; returns counts for the log and tests. */
export async function remindGettingStarted(
  ctx: AppContext,
  opts: { perRun?: number } = {},
): Promise<Record<OnboardingKind, ReminderRun>> {
  const per = opts.perRun ?? ORGS_PER_RUN;
  const [start, next] = SPECS;
  // In order; one needs nothing assessed and the other something, so never both on one day.
  return { start: await runKind(ctx, start, per), "next-step": await runKind(ctx, next, per) };
}
