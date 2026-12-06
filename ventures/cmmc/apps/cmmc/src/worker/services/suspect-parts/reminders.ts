// The suspect parts report-date email (ROADMAP, "Suspect parts reminders"): a dated email to an
// organization's admins and owners when a suspect item's 60-day notice and GIDEP report date
// (FAR 52.246-26 (b)(2) and (b)(4), where it applies) is 14 days out, 3 days out, and once after it
// passes with a report step still unsent. Stages and which rows count: src/shared/suspect-reminders.ts.
//
// Rules (docs/EMAIL.md, "Suspect parts reminders"), the same as the affirmation reminder:
// - The daily cron (src/worker/index.ts) runs remindSuspectReportsDue once a day.
// - To members with role admin or owner, with a confirmed address where sign-in needs one, who have
//   not turned it off (`member_notifications.suspect_reminders`, on by default). Every message
//   carries a signed one-click unsubscribe link (RFC 8058) when the deployment has an AUTH_SECRET.
// - One message per member per organization per day, listing every item that reached a stage.
// - Each (item, report date, stage) is claimed in `suspect_reminder_sent` before any mail goes out,
//   so overlapping runs never send it twice. A failed send is logged with counts and not retried.
// - The text names the shop's own register numbers, items and suppliers (its own records, sent only
//   to its own admins), says what is still to send, and that the app does not report to GIDEP and
//   does not decide whether the clause applies or whether an item is counterfeit.

import type { ReminderUnsubscribeStatus } from "@shared/affirmation-reminders";
import {
  dueSuspectReminders,
  OVERDUE_STAGE,
  oldestAwareInStage,
  type SuspectReminder,
  type SuspectReminderSettings,
} from "@shared/suspect-reminders";
import { and, eq, gte, inArray, isNull } from "drizzle-orm";
import type { AppContext } from "../../context";
import {
  member,
  memberNotifications,
  organization,
  suspectPart,
  suspectReminderSent,
  user,
} from "../../db/schema";
import type { Env } from "../../env";
import { unsubscribeQuery, unsubscribeSecret } from "../../lib/unsubscribe-token";
import { isSafeEmailAddress, sanitizeHeaderValue } from "../../ports/email";
import { requiresEmailVerification } from "../auth/auth";

const RECIPIENT_ROLES = ["owner", "admin"] as const;

const oneLine = (s: string, max: number) => sanitizeHeaderValue(s, max);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const isOverdue = (r: SuspectReminder) => r.stage === OVERDUE_STAGE;
const when = (r: SuspectReminder) =>
  r.daysLeft < 0
    ? `passed ${plural(-r.daysLeft, "day")} ago`
    : r.daysLeft === 0
      ? "today"
      : `in ${plural(r.daysLeft, "day")}`;
const MISSING_LABEL = { notice: "written notice", gidep: "GIDEP report" } as const;

/** The reminder's subject and text. Pure, so the wording is tested without a database. */
export function suspectReminderEmail(f: {
  appUrl: string;
  orgName: string;
  reminders: readonly SuspectReminder[];
  /** The signed /unsubscribe page, or null when the deployment cannot sign links. */
  unsubscribePage: string | null;
}): { subject: string; text: string } {
  const base = f.appUrl.replace(/\/+$/, "");
  const org = oneLine(f.orgName, 80) || "your organization";
  const overdue = f.reminders.filter(isOverdue);
  const soon = f.reminders.filter((r) => !isOverdue(r));
  const block = (list: readonly SuspectReminder[]) =>
    list.flatMap((r) => {
      const what = [oneLine(r.item, 80), r.supplier.trim() ? `from ${oneLine(r.supplier, 60)}` : ""]
        .filter(Boolean)
        .join(" ");
      return [
        `- ${oneLine(r.ref, 40)}: ${what}`,
        `  Report by ${r.reportBy} (${when(r)}). Still to send: ${r.missing
          .map((m) => MISSING_LABEL[m])
          .join(" and ")}.`,
      ];
    });
  const lines: string[] = [];
  if (overdue.length > 0) {
    lines.push(
      `In the suspect and counterfeit parts register for ${org} in CMMC Workspace, the 60 days have passed for ${
        overdue.length === 1 ? "this item" : "these items"
      } with a report step not recorded:`,
      "",
      ...block(overdue),
      "",
      "If it was sent, enter its date in the register so the row is right. This is the only email",
      "about a passed report date.",
      "",
    );
  }
  if (soon.length > 0) {
    lines.push(
      overdue.length > 0
        ? "These report dates fall due soon:"
        : `In the suspect and counterfeit parts register for ${org} in CMMC Workspace, these report dates fall due soon:`,
      "",
      ...block(soon),
      "",
    );
  }
  const first = f.reminders[0];
  const subject =
    f.reminders.length === 1 && first
      ? isOverdue(first)
        ? `Suspect item ${first.ref}: report date passed ${first.reportBy} (${org})`
        : `Suspect item ${first.ref}: report due ${when(first)} (${org})`
      : overdue.length > 0
        ? `${plural(overdue.length, "suspect item")} past the 60-day report date (${org})`
        : `${plural(f.reminders.length, "suspect item")} due to report soon (${org})`;
  const text = [
    ...lines,
    `Open the register: ${base}/?tab=suppliers`,
    "",
    "The report date is the day aware plus 60 days, the period FAR 52.246-26 (b)(2) and (b)(4) give for",
    "the written notice and the GIDEP report where that clause is in your contract or flowed down to",
    "you. Whether it applies, and whether an item is counterfeit, is for your organization to decide.",
    "CMMC Workspace does not report to GIDEP or notify anyone for you.",
    "",
    `You get this because you are an admin of ${org} in CMMC Workspace.`,
    f.unsubscribePage
      ? `Stop these emails (one click, no sign-in): ${f.unsubscribePage}`
      : "Stop these emails on the Suspect and counterfeit parts card of the Suppliers tab.",
  ].join("\n");
  return { subject: oneLine(subject, 160), text };
}

/** The two unsubscribe links for one member, or null without a signing secret (local dev). */
export async function suspectReminderLinks(
  env: Pick<Env, "APP_URL" | "AUTH_SECRET">,
  orgId: string,
  userId: string,
): Promise<{ page: string; oneClick: string } | null> {
  const secret = unsubscribeSecret(env);
  if (!secret) return null;
  const q = await unsubscribeQuery(secret, orgId, userId, "suspect_reminders");
  const base = env.APP_URL.replace(/\/+$/, "");
  return {
    page: `${base}/unsubscribe?list=suspect-reminders&${q}`,
    oneClick: `${base}/api/unsubscribe/suspect-reminders?${q}`,
  };
}

async function settingFor(ctx: AppContext, orgId: string, userId: string) {
  const row = await ctx.db
    .select({ on: memberNotifications.suspectReminders })
    .from(memberNotifications)
    .where(and(eq(memberNotifications.orgId, orgId), eq(memberNotifications.userId, userId)))
    .get();
  return row?.on ?? true;
}

async function saveSetting(ctx: AppContext, orgId: string, userId: string, on: boolean) {
  await ctx.db
    .insert(memberNotifications)
    .values({ orgId, userId, suspectReminders: on })
    .onConflictDoUpdate({
      target: [memberNotifications.orgId, memberNotifications.userId],
      set: { suspectReminders: on, updatedAt: ctx.now() },
    });
}

/** The signed-in member's own setting, for the Suspect and counterfeit parts card. */
export async function suspectReminderSettings(
  ctx: AppContext,
  orgId: string,
  userId: string,
  role: string,
): Promise<SuspectReminderSettings> {
  return {
    on: await settingFor(ctx, orgId, userId),
    eligible: (RECIPIENT_ROLES as readonly string[]).includes(role),
    delivers: ctx.email.delivers,
  };
}

export async function saveSuspectReminderSettings(
  ctx: AppContext,
  orgId: string,
  userId: string,
  role: string,
  on: boolean,
): Promise<SuspectReminderSettings> {
  await saveSetting(ctx, orgId, userId, on);
  ctx.logger.info("suspect_part.reminders_changed", { orgId, on });
  return suspectReminderSettings(ctx, orgId, userId, role);
}

/** What the signed link shows: the organization and whether the email is on. Changes nothing. */
export async function suspectReminderStatus(
  ctx: AppContext,
  orgId: string,
  userId: string,
): Promise<ReminderUnsubscribeStatus> {
  const org = await ctx.db
    .select({ name: organization.name })
    .from(organization)
    .where(eq(organization.id, orgId))
    .get();
  return { orgName: org?.name ?? null, on: await settingFor(ctx, orgId, userId) };
}

/** The one-click unsubscribe: turns off this member's suspect parts email for this organization. */
export async function unsubscribeSuspectReminders(ctx: AppContext, orgId: string, userId: string) {
  const org = await ctx.db
    .select({ id: organization.id })
    .from(organization)
    .where(eq(organization.id, orgId))
    .get();
  const u = await ctx.db.select({ id: user.id }).from(user).where(eq(user.id, userId)).get();
  if (org && u) await saveSetting(ctx, orgId, userId, false);
  ctx.logger.info("suspect_part.reminders_unsubscribed", { orgId });
}

const redact = (e: unknown) =>
  String(e)
    .replace(/[^\s@<>"']+@[^\s@<>"']+/g, "[address]")
    .slice(0, 300);

/** The daily run. Never throws; returns counts for the log and tests. */
export async function remindSuspectReportsDue(
  ctx: AppContext,
): Promise<{ orgs: number; reminders: number; emails: number; skipped: number; failed: number }> {
  const out = { orgs: 0, reminders: 0, emails: 0, skipped: 0, failed: 0 };
  const today = ctx.now().toISOString().slice(0, 10);
  let open: (typeof suspectPart.$inferSelect)[];
  try {
    // Only open rows recent enough to be in a stage today; the pure filter does the rest.
    open = await ctx.db
      .select()
      .from(suspectPart)
      .where(and(isNull(suspectPart.closedOn), gte(suspectPart.awareOn, oldestAwareInStage(today))))
      .all();
  } catch (e) {
    ctx.logger.error("suspect_part.reminder_list_failed", { error: redact(e) });
    return out;
  }
  const byOrg = new Map<string, (typeof suspectPart.$inferSelect)[]>();
  for (const r of open) byOrg.set(r.orgId, [...(byOrg.get(r.orgId) ?? []), r]);
  const needVerified = requiresEmailVerification(ctx.env);
  for (const [orgId, rows] of byOrg) {
    const log = ctx.logger.child({ orgId });
    try {
      const due = dueSuspectReminders(rows, today);
      if (due.length === 0) continue;
      // Claim first: only the rows this run inserted are mailed.
      const claimed = await ctx.db
        .insert(suspectReminderSent)
        .values(
          due.map((r) => ({
            orgId,
            suspectId: r.id,
            reportBy: r.reportBy,
            stage: r.stage,
            sentAt: ctx.now(),
          })),
        )
        .onConflictDoNothing()
        .returning({
          suspectId: suspectReminderSent.suspectId,
          reportBy: suspectReminderSent.reportBy,
          stage: suspectReminderSent.stage,
        });
      const reminders = due.filter((r) =>
        claimed.some(
          (c) => c.suspectId === r.id && c.reportBy === r.reportBy && c.stage === r.stage,
        ),
      );
      if (reminders.length === 0) continue;
      out.orgs++;
      out.reminders += reminders.length;

      const [org, recipients] = await Promise.all([
        ctx.db
          .select({ name: organization.name })
          .from(organization)
          .where(eq(organization.id, orgId))
          .get(),
        ctx.db
          .select({
            userId: user.id,
            email: user.email,
            verified: user.emailVerified,
            on: memberNotifications.suspectReminders,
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
          .where(and(eq(member.organizationId, orgId), inArray(member.role, [...RECIPIENT_ROLES])))
          .all(),
      ]);
      for (const r of recipients) {
        if (r.on === false || (needVerified && !r.verified) || !isSafeEmailAddress(r.email)) {
          out.skipped++;
          continue;
        }
        try {
          const links = await suspectReminderLinks(ctx.env, orgId, r.userId);
          const mail = suspectReminderEmail({
            appUrl: ctx.env.APP_URL,
            orgName: org?.name ?? "",
            reminders,
            unsubscribePage: links?.page ?? null,
          });
          await ctx.email.send({
            to: [r.email],
            subject: mail.subject,
            text: mail.text,
            fromName: "CMMC Workspace",
            ...(links
              ? {
                  headers: {
                    "List-Unsubscribe": `<${links.oneClick}>`,
                    "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
                  },
                }
              : {}),
          });
          out.emails++;
        } catch (e) {
          out.failed++;
          log.warn("suspect_part.reminder_failed", {
            reminders: reminders.length,
            error: redact(e),
          });
        }
      }
    } catch (e) {
      out.failed++;
      log.warn("suspect_part.reminder_org_failed", { error: redact(e) });
    }
  }
  ctx.logger.info("suspect_part.reminders", out);
  return out;
}
