// California 540-ES figures saved to the shop (services/books/ca-estimate-settings.ts) and the calendar
// feed's California dates (services/books/estimate-calendar.ts): owners and admins only, per year, in the
// shop's export; with "I live in California all year" ticked the feed lists the April, June and January
// 540-ES dates with the amount the page's California card works out, and unticking takes them out.
import { env } from "cloudflare:workers";
import { caEstimate } from "@shared/ca-estimated-tax";
import { escapeText } from "@shared/estimate-ics";
import { createAppContext } from "@worker/context";
import { member } from "@worker/db/schema";
import type { Env } from "@worker/env";
import { newId } from "@worker/lib/ids";
import { calendarForToken } from "@worker/services/books/estimate-calendar";
import { yearEstimate } from "@worker/services/books/estimate-reminders";
import { describe, expect, it } from "vitest";
import { api, createTestUser, json, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const caPath = (t: Tenant, year = 2026) =>
  `/api/orgs/${t.orgId}/reports/estimated-tax/california/${year}`;
const settingsPath = (t: Tenant, year = 2026) =>
  `/api/orgs/${t.orgId}/reports/estimated-tax/settings/${year}`;
const feedPath = (t: Tenant) => `/api/orgs/${t.orgId}/reports/estimated-tax/calendar-feed`;

const FEDERAL = {
  filing: "single",
  wages: 0,
  otherIncome: 0,
  withholding: 0,
  priorYearTax: 4000,
  priorAgiOver150k: false,
  mileageRate: null,
  paid: [0, 0, 0, 0],
};

const CA = {
  resident: true,
  // California AGI typed (higher than the books' federal AGI), so California tax is not zero.
  caAgi: 120000,
  itemized: null,
  dependents: 1,
  extraPersonal: 0,
  priorYearTax: 900.5,
  priorYearAgi: 60000,
  withholding: 0,
  paid: [100, 0, 0, 0],
};

const ctxAt = (iso: string) =>
  createAppContext(env as unknown as Env, { now: () => new Date(`${iso}T15:00:00Z`) });
const tokenOf = (url: string | null) =>
  (url ?? "").split("/api/calendar/")[1]?.replace(/\.ics$/, "") ?? "";
const unfold = (ics: string) => ics.replace(/\r\n /g, "");
const usd = (cents: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(cents / 100);

async function addMember(t: Tenant, role: "viewer" | "editor" | "admin") {
  const u = await createTestUser();
  await testDb()
    .insert(member)
    .values({ id: newId("mem"), organizationId: t.orgId, userId: u.id, role });
  return u;
}

describe("the California figures", () => {
  it("are saved per year by owners and admins only, and go with the shop's export", async () => {
    const t = await setupTenant();
    const none = await json<{ settings: unknown }>(await api(caPath(t), { as: t.userId }));
    expect(none.settings).toBeNull();

    const put = await api(caPath(t), { method: "PUT", as: t.userId, json: CA });
    expect(put.status).toBe(200);
    const saved = await json<{ settings: typeof CA & { updatedAt: string } }>(put);
    const { updatedAt, ...rest } = saved.settings;
    expect(rest).toEqual(CA);
    expect(updatedAt).toBeTruthy();
    // Another year is its own row.
    const other = await json<{ settings: unknown }>(await api(caPath(t, 2027), { as: t.userId }));
    expect(other.settings).toBeNull();

    // Bad figures are refused.
    for (const bad of [
      { ...CA, dependents: -1 },
      { ...CA, extraPersonal: 5 },
      { ...CA, withholding: -1 },
      { ...CA, paid: [0, 0, 0] },
    ]) {
      expect((await api(caPath(t), { method: "PUT", as: t.userId, json: bad })).status).toBe(400);
    }

    for (const role of ["editor", "viewer"] as const) {
      const m = await addMember(t, role);
      expect((await api(caPath(t), { as: m.id })).status).toBe(403);
      expect((await api(caPath(t), { method: "PUT", as: m.id, json: CA })).status).toBe(403);
    }
    const admin = await addMember(t, "admin");
    expect((await api(caPath(t), { as: admin.id })).status).toBe(200);
    const stranger = await setupTenant();
    expect((await api(caPath(t), { as: stranger.userId })).status).toBe(404);

    const exported = await json<{ records: Record<string, unknown[]> }>(
      await api(`/api/orgs/${t.orgId}/export`, { as: t.userId }),
    );
    expect(exported.records.caEstimateSettings).toHaveLength(1);

    expect((await api(caPath(t), { method: "DELETE", as: t.userId })).status).toBe(200);
    expect((await api(caPath(t), { method: "DELETE", as: t.userId })).status).toBe(404);
  });
});

describe("the calendar feed's California dates", () => {
  it("carry the California card's amount while the box is ticked, and leave with it", async () => {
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
      (await api(settingsPath(t), { method: "PUT", as: t.userId, json: FEDERAL })).status,
    ).toBe(200);
    expect((await api(caPath(t), { method: "PUT", as: t.userId, json: CA })).status).toBe(200);
    const made = await api(feedPath(t), { method: "POST", as: t.userId });
    const { url } = await json<{ url: string }>(made);

    const today = "2026-12-01";
    const ctx = ctxAt(today);
    const federal = await yearEstimate(ctx, t.orgId, 2026, today);
    const agi = federal?.projected?.agi;
    expect(agi).toBeTypeOf("number");
    const ca = caEstimate({
      year: 2026,
      filing: "single",
      federalAgi: agi as number,
      caAgi: 12_000_000,
      dependents: 1,
      priorYearTax: 90_050,
      priorYearAgi: 6_000_000,
      withholding: 0,
      paid: [10_000, 0, 0, 0],
      asOf: today,
    });
    const jan = ca?.rows[3];
    expect(jan && jan.stillToPay > 0).toBe(true);
    if (!jan) return;

    const ics = unfold((await calendarForToken(ctx, tokenOf(url))) ?? "");
    const events = ics.split("BEGIN:VEVENT").slice(1);
    const caJan = events.find((e) => e.includes("UID:ca-estimated-tax-2026-q4-")) ?? "";
    expect(caJan).toContain(`DTSTART;VALUE=DATE:${jan.due.replace(/-/g, "")}`);
    expect(caJan).toContain(
      `SUMMARY:${escapeText(`California estimated tax: ${usd(jan.stillToPay)} due`)}`,
    );
    expect(caJan).toContain("Form 540-ES");
    expect(caJan).toContain("TRIGGER:-P7D");
    // The federal January date is still there, as before.
    expect(events.some((e) => e.includes("UID:estimated-tax-2026-q4-"))).toBe(true);
    // California asks for nothing in September: no event for it.
    expect(events.some((e) => e.includes("UID:ca-estimated-tax-2026-q3-"))).toBe(false);
    // June has passed: listed, no amount, no reminder.
    const caJun = events.find((e) => e.includes("UID:ca-estimated-tax-2026-q2-")) ?? "";
    expect(caJun).toContain("SUMMARY:California estimated tax payment due");
    expect(caJun).not.toContain("TRIGGER");
    // 2027 has no California figures: no California dates for it.
    expect(events.some((e) => e.includes("UID:ca-estimated-tax-2027-"))).toBe(false);

    // Unticking the box keeps the figures but clears California from the calendar.
    await api(caPath(t), { method: "PUT", as: t.userId, json: { ...CA, resident: false } });
    const after = unfold((await calendarForToken(ctx, tokenOf(url))) ?? "");
    expect(after).not.toContain("ca-estimated-tax-");
    expect(after).toContain("UID:estimated-tax-2026-q4-");
  });
});
