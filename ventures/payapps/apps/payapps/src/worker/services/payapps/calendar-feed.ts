// The deadline calendar feed (src/shared/deadline-calendar.ts): a member's own subscription link
// for one company, read by Google Calendar, Outlook or Apple Calendar without signing in. The link's
// 256-bit token is the credential, so only its SHA-256 is stored (schema/calendar-feeds.ts) and the
// link is shown once, when made; making a new one replaces the old one, and turning it off deletes
// it. A feed answers only while its member still belongs to the company. The sample job is left out.
import { type CalendarEvent, deadlineEvents, icsCalendar } from "@shared/deadline-calendar";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { calendarFeeds, member, organization } from "../../db/schema";
import { notFound } from "../../lib/errors";
import { companyDocumentInputs } from "../company-documents";
import { certificateInputs } from "../insurance";
import { isoDay, orgCashReport } from "./cash";
import { companyCloseoutInputs } from "./closeout";
import { companyPunchInputs } from "./punch-list";
import { companyRfiInputs } from "./rfis";
import { companySubmittalInputs } from "./submittals";
import { tokenHash } from "./tm-sign-requests";

const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
/** lastFetchedAt is written at most this often, so a calendar polling every few minutes costs no writes. */
const FETCH_STAMP_MS = 60 * 60 * 1000;

export interface CalendarFeedSetting {
  enabled: boolean;
  createdAt: string | null;
  lastFetchedAt: string | null;
}

export interface CalendarFeedLink {
  /** https link, for "From URL" in Google Calendar and Outlook. */
  url: string;
  /** The same link as webcal://, which opens the calendar app's subscribe dialog. */
  webcalUrl: string;
}

const appUrl = (ctx: AppContext) => ctx.env.APP_URL.replace(/\/+$/, "");

function newToken(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function getCalendarFeed(
  ctx: AppContext,
  orgId: string,
  userId: string,
): Promise<CalendarFeedSetting> {
  const row = await ctx.db
    .select({ createdAt: calendarFeeds.createdAt, lastFetchedAt: calendarFeeds.lastFetchedAt })
    .from(calendarFeeds)
    .where(and(eq(calendarFeeds.orgId, orgId), eq(calendarFeeds.userId, userId)))
    .get();
  return {
    enabled: row !== undefined,
    createdAt: row?.createdAt.toISOString() ?? null,
    lastFetchedAt: row?.lastFetchedAt?.toISOString() ?? null,
  };
}

/** Makes the member's link, replacing any earlier one (which stops working at once). */
export async function createCalendarFeed(
  ctx: AppContext,
  orgId: string,
  userId: string,
): Promise<CalendarFeedLink & { setting: CalendarFeedSetting }> {
  const token = newToken();
  const hash = await tokenHash(token);
  const now = ctx.now();
  await ctx.db
    .insert(calendarFeeds)
    .values({ orgId, userId, tokenHash: hash, createdAt: now })
    .onConflictDoUpdate({
      target: [calendarFeeds.orgId, calendarFeeds.userId],
      set: { tokenHash: hash, createdAt: now, lastFetchedAt: null },
    });
  const url = `${appUrl(ctx)}/api/calendar/${token}.ics`;
  return {
    url,
    webcalUrl: url.replace(/^https?:\/\//, "webcal://"),
    setting: await getCalendarFeed(ctx, orgId, userId),
  };
}

export async function deleteCalendarFeed(ctx: AppContext, orgId: string, userId: string) {
  await ctx.db
    .delete(calendarFeeds)
    .where(and(eq(calendarFeeds.orgId, orgId), eq(calendarFeeds.userId, userId)));
}

/** The company's events as of today (UTC), the sample job left out. */
export async function companyDeadlineEvents(
  ctx: AppContext,
  orgId: string,
): Promise<CalendarEvent[]> {
  const [report, certificates, documents, rfis, submittals, punch, closeout] = await Promise.all([
    orgCashReport(ctx, orgId, { excludeSample: true }),
    certificateInputs(ctx, orgId),
    companyDocumentInputs(ctx, orgId),
    companyRfiInputs(ctx, orgId, { excludeSample: true }),
    companySubmittalInputs(ctx, orgId, { excludeSample: true }),
    companyPunchInputs(ctx, orgId, { excludeSample: true }),
    companyCloseoutInputs(ctx, orgId, { excludeSample: true }),
  ]);
  const base = appUrl(ctx);
  return deadlineEvents(
    { report, certificates, documents, rfis, submittals, punch, closeout },
    { orgId, appUrl: base, uidDomain: new URL(base).hostname, today: isoDay(ctx.now()) },
  );
}

/**
 * The feed for a link's token, or 404: a malformed or unknown token, or a member who has left the
 * company. Never says which, so a guessed link learns nothing.
 */
export async function calendarFeedIcs(ctx: AppContext, token: string): Promise<string> {
  if (!TOKEN_RE.test(token)) throw notFound("Calendar");
  const feed = await ctx.db
    .select()
    .from(calendarFeeds)
    .where(eq(calendarFeeds.tokenHash, await tokenHash(token)))
    .get();
  if (!feed) throw notFound("Calendar");
  const [m, org] = await Promise.all([
    ctx.db
      .select({ id: member.id })
      .from(member)
      .where(and(eq(member.organizationId, feed.orgId), eq(member.userId, feed.userId)))
      .get(),
    ctx.db
      .select({ name: organization.name })
      .from(organization)
      .where(eq(organization.id, feed.orgId))
      .get(),
  ]);
  if (!m || !org) throw notFound("Calendar");
  const now = ctx.now();
  if (!feed.lastFetchedAt || now.getTime() - feed.lastFetchedAt.getTime() >= FETCH_STAMP_MS) {
    await ctx.db
      .update(calendarFeeds)
      .set({ lastFetchedAt: now })
      .where(and(eq(calendarFeeds.orgId, feed.orgId), eq(calendarFeeds.userId, feed.userId)));
  }
  const events = await companyDeadlineEvents(ctx, feed.orgId);
  return icsCalendar(events, { name: `${org.name} deadlines (PayApps)`, stamp: now });
}
