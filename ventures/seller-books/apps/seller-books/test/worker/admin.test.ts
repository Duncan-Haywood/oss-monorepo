// Platform admin API (/api/admin/*): the gate (verified PLATFORM_ADMIN_EMAILS session or the
// console's service token), the audit trail, cross-tenant reads, and metrics built only from what
// the Paddle webhook recorded (MRR, trials, cancellations, failed payments) + the owner email.
import type { AdminAccountsPage, ProductAdminMetrics } from "@admin-metrics";
import { fakeWebhookRequest, signCheckoutToken } from "@billing";
import { SAMPLE_METADATA } from "@shared/sample-shop";
import { testFakes } from "@worker/context";
import {
  adminAuditLog,
  expense,
  importBatch,
  inventoryItem,
  organization,
  pendingCheckouts,
  sale,
  user,
} from "@worker/db/schema";
import { newId } from "@worker/lib/ids";
import { desc, eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { api, BASE, setupTenant as baseTenant, testDb, worker } from "./helpers";

/** api() that asserts the status and returns the parsed JSON body. */
async function call<T>(path: string, init: Parameters<typeof api>[1] = {}): Promise<T> {
  const res = await api(path, init);
  const text = await res.text();
  if (res.status !== 200) throw new Error(`GET ${path}: ${res.status} ${text}`);
  return JSON.parse(text) as T;
}

/** A Free org (no subscription row) with its owner, plus the owner's row (for the email checks). */
async function setupTenant() {
  const t = await baseTenant("owner", null);
  const u = await testDb().select().from(user).where(eq(user.id, t.userId)).get();
  if (!u) throw new Error("tenant user missing");
  return { ...t, user: u };
}

const ADMIN_EMAIL = "owner-admin@example.test";
const SERVICE_TOKEN = "test-admin-service-token-0123456789abcdef";
const AUTH_SECRET = "test-secret-test-secret-test-secret-0123456789";
const bearer = { Authorization: `Bearer ${SERVICE_TOKEN}` };

/** The listed admin (verified), or the same address upper-cased and NOT verified. */
async function adminUser(verified = true) {
  const email = verified ? ADMIN_EMAIL : ADMIN_EMAIL.toUpperCase();
  await testDb()
    .insert(user)
    .values({ id: `usr_${crypto.randomUUID()}`, name: "Owner", email, emailVerified: verified })
    .onConflictDoNothing();
  const row = await testDb().select({ id: user.id }).from(user).where(eq(user.email, email)).get();
  if (!row) throw new Error("admin user missing");
  return row.id;
}

let seq = 0;
async function paidWebhook(
  orgId: string,
  subId: string,
  status: "trialing" | "active" | "past_due" | "canceled",
  extra: { price?: Record<string, unknown>; cancelAtPeriodEnd?: boolean; checkout?: boolean } = {},
) {
  let customData: Record<string, unknown> | undefined;
  if (extra.checkout) {
    const id = `pco_${newId("bev").slice(4)}`;
    await testDb()
      .insert(pendingCheckouts)
      .values({
        id,
        orgId,
        planKey: "side",
        interval: "month",
        expiresAt: new Date(Date.now() + 3_600_000),
      });
    customData = { checkoutToken: await signCheckoutToken(AUTH_SECRET, id, orgId) };
  }
  const req = await fakeWebhookRequest(`${BASE}/api/billing/webhook`, {
    providerEventId: `evt_admin_${++seq}`,
    type: "subscription.updated",
    occurredAt: new Date(Date.now() - 60_000 + seq).toISOString(),
    customData,
    subscription: {
      planKey: "side",
      status,
      providerCustomerId: `ctm_${subId}`,
      providerSubscriptionId: subId,
      cancelAtPeriodEnd: extra.cancelAtPeriodEnd ?? false,
      price: {
        unitAmountMinor: 19_900,
        currency: "USD",
        interval: "month",
        frequency: 1,
        quantity: 1,
        discounted: false,
        ...extra.price,
      } as never,
    },
  });
  const res = await worker.fetch(req);
  expect(await res.json()).toEqual({ outcome: "applied" });
}

describe("admin gate", () => {
  it("401 signed out, 403 for a normal member, an unverified listed address, or a wrong token", async () => {
    expect((await api("/api/admin/metrics")).status).toBe(401);
    const t = await setupTenant();
    expect((await api("/api/admin/metrics", { as: t.userId })).status).toBe(403);
    const unverified = await adminUser(false);
    expect((await api("/api/admin/metrics", { as: unverified })).status).toBe(403);
    expect(
      (await api("/api/admin/accounts", { headers: { Authorization: "Bearer wrong-token" } }))
        .status,
    ).toBe(403);
    // A wrong token is refused even alongside an admin session.
    const admin = await adminUser();
    expect(
      (await api("/api/admin/metrics", { as: admin, headers: { Authorization: "Bearer nope" } }))
        .status,
    ).toBe(403);
  });

  it("lets a verified listed admin and the service token in, and audits every read", async () => {
    const admin = await adminUser();
    const m = await call<ProductAdminMetrics>("/api/admin/metrics?days=7", { as: admin });
    expect(m.product).toBe("seller-books");
    expect(m.signups.byDay).toHaveLength(7);
    const res = await api("/api/admin/accounts?list=recent", { headers: bearer });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("no-store");

    const rows = await testDb()
      .select()
      .from(adminAuditLog)
      .orderBy(desc(adminAuditLog.createdAt))
      .all();
    expect(
      rows.some(
        (r) => r.action === "admin.metrics_read" && r.actorType === "user" && r.actorId === admin,
      ),
    ).toBe(true);
    expect(
      rows.some(
        (r) =>
          r.action === "admin.accounts_read" &&
          r.actorType === "service" &&
          r.actorId === "admin-console",
      ),
    ).toBe(true);
  });

  it("validates query parameters", async () => {
    expect((await api("/api/admin/metrics?days=0", { headers: bearer })).status).toBe(400);
    expect((await api("/api/admin/accounts?list=everything", { headers: bearer })).status).toBe(
      400,
    );
  });
});

describe("read-only metrics token (agents)", () => {
  const metricsBearer = { Authorization: "Bearer test-admin-metrics-token-0123456789abcdef" };
  it("reads aggregate metrics but never the per-person account lists", async () => {
    const res = await api("/api/admin/metrics", { headers: metricsBearer });
    expect(res.status).toBe(200);
    for (const list of ["recent", "trials", "churn"]) {
      expect(
        (await api(`/api/admin/accounts?list=${list}`, { headers: metricsBearer })).status,
      ).toBe(403);
    }
    const rows = await testDb().select().from(adminAuditLog).all();
    expect(
      rows.some((r) => r.actorId === "metrics-agent" && r.action === "admin.metrics_read"),
    ).toBe(true);
    expect(
      rows.some((r) => r.actorId === "metrics-agent" && r.action === "admin.accounts_read"),
    ).toBe(false);
  });
});

describe("cross-tenant reads", () => {
  it("only a platform admin sees every org; a tenant member sees neither the admin API nor another org", async () => {
    const a = await setupTenant();
    const b = await setupTenant();
    await testDb()
      .update(organization)
      .set({ name: "Bravo Resale" })
      .where(eq(organization.id, b.orgId));

    expect((await api("/api/admin/accounts", { as: a.userId })).status).toBe(403);
    expect((await api(`/api/orgs/${b.orgId}/sales`, { as: a.userId })).status).toBe(404);

    const page = await call<AdminAccountsPage>("/api/admin/accounts?list=recent&limit=200", {
      headers: bearer,
    });
    const ids = page.items.map((i) => i.orgId);
    expect(ids).toContain(a.orgId);
    expect(ids).toContain(b.orgId);
    const bravo = page.items.find((i) => i.orgId === b.orgId);
    expect(bravo?.orgName).toBe("Bravo Resale");
    expect(bravo?.owner?.email).toBe(b.user.email);
    // Metadata only: no tenant content keys.
    expect(Object.keys(bravo ?? {}).sort()).toEqual(
      [
        "cancelAtPeriodEnd",
        "canceledAt",
        "createdAt",
        "currentPeriodEnd",
        "firstPaidAt",
        "mrr",
        "orgId",
        "orgName",
        "owner",
        "planKey",
        "status",
        "trialStartedAt",
      ].sort(),
    );
  });

  it("lists 200 orgs with their owners, past D1's 100 bound parameters a statement", async () => {
    // The owner lookup once bound every listed org id in one IN (...): with 100 or more orgs on
    // the page D1 refused the statement and the console got a 500 (same bug as PayApps, fixed
    // there 2026-11-27).
    const tenants = [];
    for (let i = 0; i < 120; i++) tenants.push(await setupTenant());
    const page = await call<AdminAccountsPage>("/api/admin/accounts?list=recent&limit=200", {
      headers: bearer,
    });
    expect(page.items.length).toBeGreaterThanOrEqual(120);
    const byId = new Map(page.items.map((i) => [i.orgId, i]));
    for (const t of tenants) expect(byId.get(t.orgId)?.owner?.email).toBe(t.user.email);
  });
});

describe("metrics from webhooks", () => {
  it("MRR, trials, conversions, cancellations and failed payments come only from recorded events", async () => {
    const before = await call<ProductAdminMetrics>("/api/admin/metrics", { headers: bearer });
    const usd = (m: ProductAdminMetrics) =>
      m.mrr.byCurrency.find((c) => c.currency === "USD")?.amountMinor ?? 0;
    expect(before.llmSpend).toBeNull();

    // A trial that converts: counted once as started, once as converted, and its MRR appears.
    const t1 = await setupTenant();
    await paidWebhook(t1.orgId, "sub_admin_1", "trialing", { checkout: true });
    const mid = await call<ProductAdminMetrics>("/api/admin/metrics", { headers: bearer });
    expect(mid.trials.current).toBe(before.trials.current + 1);
    expect(mid.trials.startedInWindow).toBe(before.trials.startedInWindow + 1);
    expect(usd(mid)).toBe(usd(before)); // trialing is not revenue

    const mailBefore = testFakes.email.sent.length;
    await paidWebhook(t1.orgId, "sub_admin_1", "active");
    const newMail = testFakes.email.sent.slice(mailBefore);
    expect(newMail).toHaveLength(1);
    expect(newMail[0]?.to).toEqual([ADMIN_EMAIL]);
    expect(newMail[0]?.text).toContain("Test Shop");
    expect(newMail[0]?.text).toContain(t1.user.email);
    expect(newMail[0]?.text).toContain("USD 199.00 per month");
    // A renewal on the same subscription is not "new".
    await paidWebhook(t1.orgId, "sub_admin_1", "active");
    expect(testFakes.email.sent.length).toBe(mailBefore + 1);

    // An annual subscription (×1/12), a discounted one (unpriced, never guessed), a past_due one.
    const t2 = await setupTenant();
    await paidWebhook(t2.orgId, "sub_admin_2", "active", {
      checkout: true,
      price: { interval: "year", unitAmountMinor: 199_000 },
    });
    const t3 = await setupTenant();
    await paidWebhook(t3.orgId, "sub_admin_3", "active", {
      checkout: true,
      price: { discounted: true },
    });
    const t4 = await setupTenant();
    await paidWebhook(t4.orgId, "sub_admin_4", "active", {
      checkout: true,
      cancelAtPeriodEnd: true,
    });
    await paidWebhook(t4.orgId, "sub_admin_4", "past_due", { cancelAtPeriodEnd: true });

    // A trial canceled without paying: expired. A paid one canceled: a cancellation.
    const t5 = await setupTenant();
    await paidWebhook(t5.orgId, "sub_admin_5", "trialing", { checkout: true });
    await paidWebhook(t5.orgId, "sub_admin_5", "canceled");

    // A failed payment event (no subscription data; recorded by type only).
    const failed = await fakeWebhookRequest(`${BASE}/api/billing/webhook`, {
      providerEventId: `evt_admin_fail_${++seq}`,
      type: "transaction.payment_failed",
      providerSubscriptionId: "sub_admin_4",
    });
    await worker.fetch(failed);

    const after = await call<ProductAdminMetrics>("/api/admin/metrics", { headers: bearer });
    expect(usd(after) - usd(before)).toBe(19_900 + 16_583 + 19_900);
    expect(after.mrr.subscriptionsCounted - before.mrr.subscriptionsCounted).toBe(3);
    expect(after.mrr.subscriptionsUnpriced - before.mrr.subscriptionsUnpriced).toBe(1);
    expect(after.mrr.source).toBe("paddle_webhook");
    expect(after.trials.converted - before.trials.converted).toBe(1);
    expect(after.trials.expired - before.trials.expired).toBe(1);
    expect(after.cancellations.inWindow - before.cancellations.inWindow).toBe(1);
    expect(after.cancellations.scheduled - before.cancellations.scheduled).toBe(1);
    expect(after.failedPayments.pastDueNow - before.failedPayments.pastDueNow).toBe(1);
    expect(after.failedPayments.inWindow).toBe((before.failedPayments.inWindow ?? 0) + 1);
    expect(after.subscriptions.paid - before.subscriptions.paid).toBe(4);

    const trials = await call<AdminAccountsPage>("/api/admin/accounts?list=trials", {
      headers: bearer,
    });
    expect(trials.items.map((i) => i.orgId)).toEqual(expect.arrayContaining([t1.orgId, t5.orgId]));
    const churn = await call<AdminAccountsPage>("/api/admin/accounts?list=churn", {
      headers: bearer,
    });
    const churnIds = churn.items.map((i) => i.orgId);
    expect(churnIds).toEqual(expect.arrayContaining([t4.orgId, t5.orgId]));
    expect(churnIds).not.toContain(t1.orgId);
    const recent = await call<AdminAccountsPage>("/api/admin/accounts?list=recent&limit=200", {
      headers: bearer,
    });
    expect(recent.items.find((i) => i.orgId === t2.orgId)?.mrr).toEqual({
      currency: "USD",
      amountMinor: 16_583,
    });
    expect(recent.items.find((i) => i.orgId === t3.orgId)?.mrr).toBeNull();
  });

  it("counts sign-ups per day, verified vs not", async () => {
    const before = await call<ProductAdminMetrics>("/api/admin/metrics", { headers: bearer });
    await testDb()
      .insert(user)
      .values({
        id: `usr_${crypto.randomUUID()}`,
        name: "U",
        email: `${`usr_${crypto.randomUUID()}`}@example.test`,
        emailVerified: false,
      });
    const after = await call<ProductAdminMetrics>("/api/admin/metrics", { headers: bearer });
    expect(after.signups.total - before.signups.total).toBe(1);
    expect((after.signups.unverified ?? 0) - (before.signups.unverified ?? 0)).toBe(1);
    const today = after.signups.byDay.at(-1);
    expect(today?.total).toBe((before.signups.byDay.at(-1)?.total ?? 0) + 1);
    expect(after.signups.byWeek.at(-1)?.total).toBe((before.signups.byWeek.at(-1)?.total ?? 0) + 1);
  });
});

describe("activation funnel", () => {
  const cohort = (m: ProductAdminMetrics, key: "all" | "window") => {
    const c = m.activation?.cohorts.find((x) => x.key === key);
    if (!c) throw new Error(`no ${key} cohort`);
    return c;
  };
  const step = (c: ReturnType<typeof cohort>, key: string) => {
    const s = c.steps.find((x) => x.key === key);
    if (!s) throw new Error(`no step ${key}`);
    return s;
  };

  async function imported(orgId: string, userId: string) {
    await testDb()
      .insert(importBatch)
      .values({
        id: newId("imp"),
        orgId,
        platform: "ebay",
        reportKind: "transactions",
        fileName: "Secret Vintage Finds.csv",
        sha256: "0".repeat(64),
        rowCount: 1,
        salesCreated: 1,
        chargesCreated: 0,
        duplicatesSkipped: 0,
        rowsSkipped: 0,
        warnings: [],
        createdBy: userId,
      });
  }

  /** An item, an order that sold it (linked or not) and one expense, as the app writes them. */
  async function stocked(orgId: string, { link, spend }: { link: boolean; spend: boolean }) {
    const itemId = newId("itm");
    const db = testDb();
    await db.insert(inventoryItem).values({
      id: itemId,
      orgId,
      title: "Secret Pyrex Bowl",
      acquiredDate: "2026-01-02",
      costCents: 400,
      status: link ? "sold" : "in_stock",
    });
    await db.insert(sale).values({
      id: newId("sal"),
      orgId,
      platform: "ebay",
      kind: "order",
      externalId: crypto.randomUUID(),
      orderId: "ORD-1",
      date: "2026-02-01",
      title: "Secret Pyrex Bowl",
      itemCents: 2_500,
      netCents: 2_100,
      inventoryItemId: link ? itemId : null,
    });
    if (spend)
      await db.insert(expense).values({
        id: newId("exp"),
        orgId,
        date: "2026-02-03",
        category: "supplies",
        amountCents: 1_234,
        vendor: "Secret Mailers Co",
      });
  }

  it("counts shops per checklist step and where each stalls, from counts only", async () => {
    const before = await call<ProductAdminMetrics>("/api/admin/metrics?days=7", {
      headers: bearer,
    });
    const b = cohort(before, "window");
    expect(b.steps.map((s) => s.key)).toEqual(["import", "cost", "link", "expenses"]);
    expect(b.steps.every((s) => !s.optional)).toBe(true);

    // Shop 1: signed up, nothing in its books.
    await setupTenant();
    // Shop 2: imported a report, no stock costs yet.
    const two = await setupTenant();
    await imported(two.orgId, two.userId);
    // Shop 3: imported and added an item, but its sale is not linked.
    const three = await setupTenant();
    await imported(three.orgId, three.userId);
    await stocked(three.orgId, { link: false, spend: false });
    // Shop 4: every step.
    const four = await setupTenant();
    await imported(four.orgId, four.userId);
    await stocked(four.orgId, { link: true, spend: true });
    // A sample shop with every step done never counts.
    const sample = await setupTenant();
    await testDb()
      .update(organization)
      .set({ metadata: SAMPLE_METADATA })
      .where(eq(organization.id, sample.orgId));
    await imported(sample.orgId, sample.userId);
    await stocked(sample.orgId, { link: true, spend: true });

    const res = await api("/api/admin/metrics?days=7", { headers: bearer });
    const text = await res.text();
    // Tenant content never reaches the owner's metrics.
    for (const secret of ["Secret Pyrex Bowl", "Secret Mailers Co", "Secret Vintage Finds"])
      expect(text).not.toContain(secret);
    const after = JSON.parse(text) as ProductAdminMetrics;
    expect(after.activation?.definition).toContain("sample shops left out");
    const a = cohort(after, "window");
    expect(a.orgs).toBe(b.orgs + 4);
    expect(cohort(after, "all").orgs).toBe(cohort(before, "all").orgs + 4);
    const delta = (key: string, f: "reached" | "stalledHere") =>
      (step(a, key)[f] ?? 0) - (step(b, key)[f] ?? 0);
    expect(delta("import", "reached")).toBe(3);
    expect(delta("import", "stalledHere")).toBe(1);
    expect(delta("cost", "reached")).toBe(2);
    expect(delta("cost", "stalledHere")).toBe(1);
    expect(delta("link", "reached")).toBe(1);
    expect(delta("link", "stalledHere")).toBe(1);
    expect(delta("expenses", "reached")).toBe(1);
    expect(delta("expenses", "stalledHere")).toBe(0);
    expect(a.complete).toBe(b.complete + 1);
    // Every shop is complete or stalled on exactly one step.
    const stalled = a.steps.reduce((n, s) => n + (s.stalledHere ?? 0), 0);
    expect(stalled + a.complete).toBe(a.orgs);
  });
});
