// The estimated-tax calendar feed: an owner or admin makes a private link (the Estimated tax page) that a
// calendar app subscribes to, served from /api/calendar/<token>.ics without a session (routes/calendar.ts).
// Each fetch lists the 1040-ES due dates (src/shared/estimate-ics.ts) with what is still to pay by each
// upcoming one, worked out from the books and the year's saved figures exactly as the reminder email does
// (estimate-reminders.ts), so the amount in the calendar moves as sales are imported.
//
// Per member, like the reminder email: the amount comes from the taxpayer's own saved figures, which only
// owners and admins can read. The token is 32 random bytes; only its SHA-256 is stored, so the link is
// shown once, when it is made. Resetting replaces the hash (the old link stops at once), turning it off
// deletes the row, and a member who leaves the shop or drops below admin gets a 404 from the next fetch.
// Anyone holding the link can read the shop's name, the due dates and the amounts; the page says so
// before a member makes one. Pattern from apps/cmmc (services/affirmations/calendar-feed.ts).
import {
  CALENDAR_TOKEN_PREFIX,
  type CalendarFeedStatus,
  type DueEvent,
  feedDueDates,
  isCalendarToken,
  renderEstimateCalendar,
} from "@shared/estimate-ics";
import type { Estimate } from "@shared/estimated-tax";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { estimateCalendarFeeds, member, organization } from "../../db/schema";
import { canHaveReminder, quarterFigures, yearEstimate } from "./estimate-reminders";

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
  return renderEstimateCalendar({
    orgId: row.orgId,
    orgName: row.orgName,
    events,
    now,
    pageUrl: pageUrl(ctx.env, row.orgId),
  });
}
