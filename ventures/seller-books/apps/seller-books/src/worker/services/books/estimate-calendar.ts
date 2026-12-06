// The estimated-tax calendar feed: an owner or admin makes a private link (the Estimated tax page) that a
// calendar app subscribes to, served from /api/calendar/<token>.ics without a session (routes/calendar.ts).
// Each fetch lists the 1040-ES due dates (src/shared/estimate-ics.ts) with what is still to pay by each
// upcoming one, worked out from the books and the year's saved figures exactly as the reminder email does
// (estimate-reminders.ts), so the amount in the calendar moves as sales are imported. A shop whose
// California 540-ES figures are saved with "I live in California all year" ticked
// (ca-estimate-settings.ts) also gets California's dates, worked from the same federal projection.
//
// Per member, like the reminder email: the amount comes from the taxpayer's own saved figures, which only
// owners and admins can read. The token is 32 random bytes; only its SHA-256 is stored, so the link is
// shown once, when it is made. Resetting replaces the hash (the old link stops at once), turning it off
// deletes the row, and a member who leaves the shop or drops below admin gets a 404 from the next fetch.
// Anyone holding the link can read the shop's name, the due dates and the amounts; the page says so
// before a member makes one. Pattern from apps/cmmc (services/affirmations/calendar-feed.ts).
import { type CaEstimate, caEstimate } from "@shared/ca-estimated-tax";
import {
  CALENDAR_TOKEN_PREFIX,
  type CalendarFeedStatus,
  type DueEvent,
  type DueFigures,
  feedCaDueDates,
  feedDueDates,
  isCalendarToken,
  renderEstimateCalendar,
} from "@shared/estimate-ics";
import type { Estimate } from "@shared/estimated-tax";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { estimateCalendarFeeds, member, organization } from "../../db/schema";
import { getCaEstimateSettings } from "./ca-estimate-settings";
import { canHaveReminder, quarterFigures, yearEstimate } from "./estimate-reminders";
import { getEstimateSettings } from "./estimate-settings";

/** One 540-ES date's amount from the year's California estimate (null: no projection to work it from). */
export function caQuarterFigures(est: CaEstimate | null, quarter: number): DueFigures {
  if (!est) return { kind: "no-amount" };
  const row = est.rows[quarter];
  if (!row) return { kind: "no-amount" };
  if (est.noPaymentDue || row.stillToPay === 0)
    return { kind: "covered", exempt: est.noPaymentDue, credited: row.paidToDate };
  return {
    kind: "amount",
    stillToPay: row.stillToPay,
    target: row.cumulativeTarget,
    credited: row.paidToDate,
  };
}

/**
 * The year's California estimate for the feed, or undefined when the shop has no California figures saved
 * for it (or the box is unticked, or no 540-ES rules are on file for the year): its dates are then left out.
 */
async function yearCaEstimate(
  ctx: AppContext,
  orgId: string,
  year: number,
  federal: Estimate | null,
  today: string,
): Promise<CaEstimate | null | undefined> {
  const ca = await getCaEstimateSettings(ctx, orgId, year);
  if (!ca?.resident) return undefined;
  const fed = await getEstimateSettings(ctx, orgId, year);
  const agi = federal?.projected?.agi;
  if (!fed || agi == null) return null;
  const cents = (d: number) => Math.round(d * 100);
  const opt = (d: number | null) => (d == null ? null : cents(d));
  return (
    caEstimate({
      year,
      filing: fed.filing,
      federalAgi: agi,
      caAgi: opt(ca.caAgi),
      itemized: opt(ca.itemized),
      dependents: ca.dependents,
      extraPersonal: ca.extraPersonal,
      priorYearTax: opt(ca.priorYearTax),
      priorYearAgi: opt(ca.priorYearAgi),
      withholding: cents(ca.withholding),
      paid: ca.paid.map(cents),
      asOf: today,
    }) ?? undefined
  );
}

/** A fetch is recorded at most this often, so a calendar polling every few minutes costs no writes. */
const FETCH_STAMP_MS = 60 * 60 * 1000;

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function newToken(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const b64 = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return `${CALENDAR_TOKEN_PREFIX}${b64}`;
}

const appUrl = (env: { APP_URL: string }) => env.APP_URL.replace(/\/+$/, "");
export const feedUrl = (env: { APP_URL: string }, token: string) =>
  `${appUrl(env)}/api/calendar/${token}.ics`;
const pageUrl = (env: { APP_URL: string }, orgId: string) =>
  `${appUrl(env)}/o/${encodeURIComponent(orgId)}/estimated-tax`;

const mine = (orgId: string, userId: string) =>
  and(eq(estimateCalendarFeeds.orgId, orgId), eq(estimateCalendarFeeds.userId, userId));

export async function calendarFeedStatus(
  ctx: AppContext,
  orgId: string,
  userId: string,
): Promise<CalendarFeedStatus> {
  const [row] = await ctx.db
    .select({
      createdAt: estimateCalendarFeeds.createdAt,
      lastFetchedAt: estimateCalendarFeeds.lastFetchedAt,
    })
    .from(estimateCalendarFeeds)
    .where(mine(orgId, userId));
  return {
    on: row !== undefined,
    createdAt: row?.createdAt.toISOString() ?? null,
    lastFetchedAt: row?.lastFetchedAt?.toISOString() ?? null,
    url: null,
  };
}

/** Makes the member's link, or replaces it (the old one stops working). Answers with the link once. */
export async function resetCalendarFeed(
  ctx: AppContext,
  orgId: string,
  userId: string,
): Promise<CalendarFeedStatus> {
  const token = newToken();
  const tokenHash = await sha256Hex(token);
  const now = ctx.now();
  await ctx.db
    .insert(estimateCalendarFeeds)
    .values({ orgId, userId, tokenHash, createdAt: now, lastFetchedAt: null })
    .onConflictDoUpdate({
      target: [estimateCalendarFeeds.orgId, estimateCalendarFeeds.userId],
      set: { tokenHash, createdAt: now, lastFetchedAt: null },
    });
  ctx.logger.info("estimate_calendar.reset", { orgId });
  return { ...(await calendarFeedStatus(ctx, orgId, userId)), url: feedUrl(ctx.env, token) };
}

export async function deleteCalendarFeed(
  ctx: AppContext,
  orgId: string,
  userId: string,
): Promise<CalendarFeedStatus> {
  await ctx.db.delete(estimateCalendarFeeds).where(mine(orgId, userId));
  return calendarFeedStatus(ctx, orgId, userId);
}

/**
 * The calendar text for a token, or null for a malformed, unknown or revoked one, or one whose member has
 * left the shop or is no longer an owner or admin.
 */
export async function calendarForToken(ctx: AppContext, token: string): Promise<string | null> {
  if (!isCalendarToken(token)) return null;
  const tokenHash = await sha256Hex(token);
  const [row] = await ctx.db
    .select({
      orgId: estimateCalendarFeeds.orgId,
      userId: estimateCalendarFeeds.userId,
      lastFetchedAt: estimateCalendarFeeds.lastFetchedAt,
      orgName: organization.name,
      role: member.role,
    })
    .from(estimateCalendarFeeds)
    .innerJoin(organization, eq(organization.id, estimateCalendarFeeds.orgId))
    .innerJoin(
      member,
      and(
        eq(member.organizationId, estimateCalendarFeeds.orgId),
        eq(member.userId, estimateCalendarFeeds.userId),
      ),
    )
    .where(eq(estimateCalendarFeeds.tokenHash, tokenHash));
  if (!row || !canHaveReminder(row.role)) return null;

  const now = ctx.now();
  if (!row.lastFetchedAt || now.getTime() - row.lastFetchedAt.getTime() >= FETCH_STAMP_MS) {
    await ctx.db
      .update(estimateCalendarFeeds)
      .set({ lastFetchedAt: now })
      .where(mine(row.orgId, row.userId));
  }

  const today = now.toISOString().slice(0, 10);
  const dates = feedDueDates(today);
  // One reading of the books per tax year with an upcoming date, however many of its dates are listed.
  const years = [...new Set(dates.filter((d) => d.due >= today).map((d) => d.year))];
  const estimates = new Map<number, Estimate | null>();
  for (const y of years) estimates.set(y, await yearEstimate(ctx, row.orgId, y, today));
  const events: DueEvent[] = dates.map((d) => ({
    ...d,
    figures: d.due < today ? null : quarterFigures(estimates.get(d.year) ?? null, d.quarter),
  }));

  // California's 540-ES dates, for a year whose California figures are saved with the box ticked. A past
  // date is listed only for such a year too, so unticking the box clears the year from the calendar.
  const caDates = feedCaDueDates(today);
  const caYears = [...new Set(caDates.map((d) => d.year))];
  const caEstimates = new Map<number, CaEstimate | null | undefined>();
  for (const y of caYears) {
    if (!estimates.has(y) && caDates.some((d) => d.year === y && d.due >= today))
      estimates.set(y, await yearEstimate(ctx, row.orgId, y, today));
    caEstimates.set(y, await yearCaEstimate(ctx, row.orgId, y, estimates.get(y) ?? null, today));
  }
  for (const d of caDates) {
    const est = caEstimates.get(d.year);
    if (est === undefined) continue;
    events.push({
      ...d,
      form: "540-ES",
      figures: d.due < today ? null : caQuarterFigures(est, d.quarter),
    });
  }
  events.sort((a, b) => a.due.localeCompare(b.due) || (a.form ?? "").localeCompare(b.form ?? ""));
  return renderEstimateCalendar({
    orgId: row.orgId,
    orgName: row.orgName,
    events,
    now,
    pageUrl: pageUrl(ctx.env, row.orgId),
  });
}
