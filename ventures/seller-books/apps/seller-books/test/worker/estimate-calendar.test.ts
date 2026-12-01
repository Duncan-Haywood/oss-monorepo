// The estimated-tax calendar feed (services/books/estimate-calendar.ts, routes/calendar.ts): an owner or
// admin makes a private link; a calendar app reads it with no session and sees each upcoming due date
// with the same amount the reminder email and the Estimated tax page show; resetting stops the old link,
// turning it off stops it, a member who drops below admin or leaves loses it, and an unknown or malformed
// token answers the same 404.
import { env } from "cloudflare:workers";
import { escapeText } from "@shared/estimate-ics";
import { createAppContext } from "@worker/context";
import { member } from "@worker/db/schema";
import type { Env } from "@worker/env";
import { newId } from "@worker/lib/ids";
import { calendarForToken } from "@worker/services/books/estimate-calendar";
import { reminderFigures } from "@worker/services/books/estimate-reminders";
import { and, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { api, createTestUser, json, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
interface Status {
  on: boolean;
  createdAt: string | null;
  lastFetchedAt: string | null;
  url: string | null;
}
const feedPath = (t: Tenant) => `/api/orgs/${t.orgId}/reports/estimated-tax/calendar-feed`;
const settingsPath = (t: Tenant, year = 2026) =>
  `/api/orgs/${t.orgId}/reports/estimated-tax/settings/${year}`;

const FIGURES = {
  filing: "single",
  wages: 0,
  otherIncome: 0,
  withholding: 0,
  priorYearTax: 4000,
  priorAgiOver150k: false,
  mileageRate: null,
  paid: [0, 0, 0, 0],
};

const ctxAt = (iso: string) =>
  createAppContext(env as unknown as Env, { now: () => new Date(`${iso}T15:00:00Z`) });
const tokenOf = (url: string | null) =>
  (url ?? "").split("/api/calendar/")[1]?.replace(/\.ics$/, "") ?? "";
const fetchFeed = (url: string | null) => api(`/api/calendar/${tokenOf(url)}.ics`);
const unfold = (ics: string) => ics.replace(/\r\n /g, "");

async function makeLink(t: Tenant, as = t.userId) {
  const res = await api(feedPath(t), { method: "POST", as });
  expect(res.status).toBe(201);
  return json<Status>(res);
}

async function addMember(t: Tenant, role: "viewer" | "editor" | "admin") {
  const u = await createTestUser();
  await testDb()
    .insert(member)
    .values({ id: newId("mem"), organizationId: t.orgId, userId: u.id, role });
  return u;
}

describe("the calendar link setting", () => {
  it("is made, shown once, reset and turned off by owners and admins only", async () => {
    const t = await setupTenant();
    const off = await json<Status>(await api(feedPath(t), { as: t.userId }));
    expect(off).toMatchObject({ on: false, url: null });

    const made = await makeLink(t);
    expect(made.on).toBe(true);
    expect(made.url).toMatch(/\/api\/calendar\/sbcal_[A-Za-z0-9_-]{43}\.ics$/);
    // The link is never shown again.
    const status = await json<Status>(await api(feedPath(t), { as: t.userId }));
    expect(status).toMatchObject({ on: true, url: null, lastFetchedAt: null });
    expect((await fetchFeed(made.url)).status).toBe(200);

    // A new link stops the old one at once.
    const again = await makeLink(t);
    expect(again.url).not.toBe(made.url);
    expect((await fetchFeed(made.url)).status).toBe(404);
    expect((await fetchFeed(again.url)).status).toBe(200);

    for (const role of ["editor", "viewer"] as const) {
      const m = await addMember(t, role);
      expect((await api(feedPath(t), { as: m.id })).status).toBe(403);
      expect((await api(feedPath(t), { method: "POST", as: m.id })).status).toBe(403);
    }
    const other = await setupTenant();
    expect((await api(feedPath(t), { method: "POST", as: other.userId })).status).toBe(404);

    // Per member: an admin's link is their own, and turning one off leaves the other.
    const admin = await addMember(t, "admin");
    const adminLink = await makeLink(t, admin.id);
    const gone = await json<Status>(await api(feedPath(t), { method: "DELETE", as: t.userId }));
    expect(gone.on).toBe(false);
    expect((await fetchFeed(again.url)).status).toBe(404);
    expect((await fetchFeed(adminLink.url)).status).toBe(200);
  });
});

describe("the feed", () => {
  it("answers without a session, as a private calendar, and stamps the fetch", async () => {
    const t = await setupTenant();
    const { url } = await makeLink(t);
    const res = await fetchFeed(url);
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Type")).toBe("text/calendar; charset=utf-8");
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
    expect(res.headers.get("X-Robots-Tag")).toBe("noindex");
    const ics = await res.text();
    expect(ics.startsWith("BEGIN:VCALENDAR\r\n")).toBe(true);
    expect(unfold(ics)).toContain("X-WR-CALNAME:Estimated tax: Test Shop");
    const status = await json<Status>(await api(feedPath(t), { as: t.userId }));
    expect(status.lastFetchedAt).not.toBeNull();
  });

  it("carries the same amount the reminder email works out, for each upcoming date", async () => {
    const t = await setupTenant();
    const sale = await api(`/api/orgs/${t.orgId}/sales`, {
      method: "POST",
      as: t.userId,
      json: {
        date: "2026-02-10",
        title: "Mid-century dresser, local pickup",
        itemCents: 2_000_000,
      },
    });
    expect(sale.status).toBe(201);
    expect(
      (await api(settingsPath(t), { method: "PUT", as: t.userId, json: FIGURES })).status,
    ).toBe(200);
    const { url } = await makeLink(t);

    const today = "2026-12-01";
    const ctx = ctxAt(today);
    const ics = unfold((await calendarForToken(ctx, tokenOf(url))) ?? "");
    const figures = await reminderFigures(
      ctx,
      t.orgId,
      { due: "2027-01-15", year: 2026, quarter: 3, daysLeft: 45 },
      today,
    );
    expect(figures.kind).toBe("amount");
    if (figures.kind !== "amount") return;
    const dollars = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
      figures.stillToPay / 100,
    );
    const events = ics.split("BEGIN:VEVENT").slice(1);
    const jan = events.find((e) => e.includes("DTSTART;VALUE=DATE:20270115")) ?? "";
    // iCalendar text escapes the comma in "$2,722.38".
    expect(jan).toContain(`SUMMARY:${escapeText(`Estimated tax: ${dollars} due`)}`);
    expect(jan).toContain("UID:estimated-tax-2026-q4-");
    expect(jan).toContain("TRIGGER:-P7D");
    // September has passed: listed, no amount, no reminder.
    const sep = events.find((e) => e.includes("DTSTART;VALUE=DATE:20260915")) ?? "";
    expect(sep).toContain("SUMMARY:Estimated tax payment due");
    expect(sep).not.toContain("TRIGGER");
    // 2027 has no saved figures yet.
    const apr = events.find((e) => e.includes("DTSTART;VALUE=DATE:20270415")) ?? "";
    expect(apr).toContain("No figures are saved for 2027");

    // A September payment that reaches the target shows the date covered on the next refresh.
    await api(settingsPath(t), {
      method: "PUT",
      as: t.userId,
      json: { ...FIGURES, paid: [0, 0, Math.ceil(figures.target / 100), 0] },
    });
    const after = unfold((await calendarForToken(ctx, tokenOf(url))) ?? "");
    const janAfter = after.split("BEGIN:VEVENT").find((e) => e.includes("20270115")) ?? "";
    expect(janAfter).toContain("SUMMARY:Estimated tax: covered so far");
  });

  it("stops for a member who is no longer an admin or has left the shop", async () => {
    const t = await setupTenant();
    const admin = await addMember(t, "admin");
    const { url } = await makeLink(t, admin.id);
    expect((await fetchFeed(url)).status).toBe(200);
    const where = and(eq(member.organizationId, t.orgId), eq(member.userId, admin.id));
    await testDb().update(member).set({ role: "editor" }).where(where);
    expect((await fetchFeed(url)).status).toBe(404);
    await testDb().update(member).set({ role: "admin" }).where(where);
    expect((await fetchFeed(url)).status).toBe(200);
    await testDb().delete(member).where(where);
    expect((await fetchFeed(url)).status).toBe(404);
  });

  it("answers the same 404 to an unknown, malformed or missing token", async () => {
    for (const path of [
      `/api/calendar/sbcal_${"A".repeat(43)}.ics`,
      "/api/calendar/sbcal_short.ics",
      `/api/calendar/sbcal_${"A".repeat(43)}`,
      "/api/calendar/x.ics",
    ]) {
      const res = await api(path);
      expect(res.status, path).toBe(404);
      expect(await res.json()).toEqual({
        error: { code: "not_found", message: "Calendar not found" },
      });
    }
  });
});
