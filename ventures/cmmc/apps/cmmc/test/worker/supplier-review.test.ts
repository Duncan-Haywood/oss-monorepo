// Supplier review (AS9100D 8.4.1.1 c; ISO 9001 8.4.1): the shop's own pass marks and review interval,
// each supplier's periodic review, the flags on the receiving log's figures, and the management
// review's supplier lines; the plan gate, roles and tenants.
import { describe, expect, it } from "vitest";
import { addToOrg, api, createTestUser, setupTenant } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, p: string) => `/api/orgs/${t.orgId}${p}`;

async function json<T>(res: Response | Promise<Response>, status = 200): Promise<T> {
  const r = await res;
  expect(r.status, await r.clone().text()).toBe(status);
  return (await r.json()) as T;
}
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10);

interface Policy {
  onTimeMin: number | null;
  acceptedMin: number | null;
  reviewEveryMonths: number;
}
interface ReceiptList {
  today: string;
  policy: Policy;
  reviews: {
    supplierId: string;
    flags: string[];
    reviewedOn: string | null;
    nextReviewOn: string | null;
  }[];
}

async function addSupplier(t: Tenant, name: string) {
  return json<{ id: string }>(
    api(path(t, "/suppliers"), {
      method: "POST",
      as: t.userId,
      json: { name, infoFlowed: "fci", requiredLevel: "l1_self" },
    }),
    201,
  );
}
const log = (t: Tenant, body: Record<string, unknown>) =>
  json(api(path(t, "/supplier-receipts"), { method: "POST", as: t.userId, json: body }), 201);
const list = (t: Tenant, as = t.userId) =>
  json<ReceiptList>(api(path(t, "/supplier-receipts"), { as }));
const setMarks = (t: Tenant, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, "/supplier-receipts/settings"), { method: "PUT", as, json: body });
const review = (t: Tenant, id: string, body: Record<string, unknown>, as = t.userId) =>
  api(path(t, `/suppliers/${id}/performance-review`), { method: "POST", as, json: body });

describe("supplier review", () => {
  it("starts with no marks and a 12-month interval, then flags against the shop's marks", async () => {
    const t = await setupTenant();
    const acme = await addSupplier(t, "Acme Anodizing");
    const heat = await addSupplier(t, "Hot Spot Heat Treat");
    // Acme: 1 of 2 on time (50%), 18 of 20 accepted (90%). Hot Spot: on time, all accepted.
    await log(t, {
      supplierId: acme.id,
      dueOn: daysAgo(10),
      receivedOn: daysAgo(12),
      quantity: 10,
    });
    await log(t, {
      supplierId: acme.id,
      dueOn: daysAgo(10),
      receivedOn: daysAgo(5),
      quantity: 10,
      rejectedQty: 2,
    });
    await log(t, { supplierId: heat.id, dueOn: daysAgo(3), receivedOn: daysAgo(3), quantity: 4 });

    const before = await list(t);
    expect(before.policy).toEqual({ onTimeMin: null, acceptedMin: null, reviewEveryMonths: 12 });
    expect(before.reviews.map((r) => r.flags)).toEqual([["never_reviewed"], ["never_reviewed"]]);

    const after = await json<ReceiptList>(
      setMarks(t, { onTimeMin: 95, acceptedMin: 98, reviewEveryMonths: 6 }),
    );
    expect(after.policy).toEqual({ onTimeMin: 95, acceptedMin: 98, reviewEveryMonths: 6 });
    const byId = new Map(after.reviews.map((r) => [r.supplierId, r]));
    expect(byId.get(acme.id)?.flags).toEqual(["below_on_time", "below_accepted", "never_reviewed"]);
    expect(byId.get(heat.id)?.flags).toEqual(["never_reviewed"]);

    // A review eight months ago is overdue on a 6-month interval; one yesterday is not.
    await json(review(t, acme.id, { reviewedOn: daysAgo(240), note: "Kept approved; CA raised" }));
    await json(review(t, heat.id, { reviewedOn: daysAgo(1) }));
    const reviewed = new Map((await list(t)).reviews.map((r) => [r.supplierId, r]));
    expect(reviewed.get(acme.id)?.flags).toEqual([
      "below_on_time",
      "below_accepted",
      "review_overdue",
    ]);
    expect(reviewed.get(heat.id)?.flags).toEqual([]);
    expect(reviewed.get(heat.id)?.reviewedOn).toBe(daysAgo(1));

    const sup = await json<{ items: { id: string; performanceReviewNote: string }[] }>(
      api(path(t, "/suppliers"), { as: t.userId }),
    );
    expect(sup.items.find((i) => i.id === acme.id)?.performanceReviewNote).toBe(
      "Kept approved; CA raised",
    );

    const mr = await json<{ facts: Record<string, string[]> }>(
      api(path(t, "/reviews"), {
        method: "POST",
        as: t.userId,
        json: { heldOn: daysAgo(0), periodFrom: daysAgo(30), periodTo: daysAgo(0) },
      }),
      201,
    );
    expect(mr.facts.suppliers).toEqual(
      expect.arrayContaining([
        "Below your pass marks today (last 365 days): Acme Anodizing (on time below your 95% mark, accepted below your 98% mark).",
        "Supplier performance reviews due today: 1 supplier of 2 with deliveries (Acme Anodizing).",
      ]),
    );
  });

  it("puts the next review dates in the calendar file as counts, never names", async () => {
    const t = await setupTenant();
    const ids = await Promise.all(
      ["Acme Anodizing", "Hot Spot Heat Treat", "Never Reviewed Inc"].map((n) => addSupplier(t, n)),
    );
    for (const s of ids)
      await log(t, { supplierId: s.id, dueOn: daysAgo(3), receivedOn: daysAgo(3), quantity: 1 });
    // Two reviewed the same day share one date; the third, never reviewed, has no date yet.
    for (const s of ids.slice(0, 2)) await json(review(t, s.id, { reviewedOn: daysAgo(1) }));
    const ics = async (tenant: Tenant) => {
      const r = await api(path(tenant, "/affirmations/calendar.ics"), { as: tenant.userId });
      expect(r.status).toBe(200);
      return (await r.text()).replace(/\r\n[ \t]/g, "");
    };
    const mine = await ics(t);
    const uids = mine.match(/UID:cmmc-[^\r\n]*-supplier-review-\d{8}@cmmc-workspace/g) ?? [];
    expect(uids).toHaveLength(1);
    expect(mine).toContain("SUMMARY:Supplier performance review due: 2 suppliers");
    expect(mine).not.toContain("Acme Anodizing");
    expect(mine).not.toContain("Never Reviewed");
    // The next date is a year after the review (the default 12-month interval).
    const next = uids[0]?.match(/(\d{8})@/)?.[1];
    const year = Number(daysAgo(1).slice(0, 4)) + 1;
    expect(next?.slice(0, 4)).toBe(String(year));
    // Another organization's file has none of them.
    expect(await ics(await setupTenant())).not.toContain("supplier-review");
  });

  it("refuses bad marks, future reviews and another org's supplier", async () => {
    const t = await setupTenant();
    const s = await addSupplier(t, "Acme");
    expect(
      (await setMarks(t, { onTimeMin: 101, acceptedMin: null, reviewEveryMonths: 12 })).status,
    ).toBe(400);
    expect(
      (await setMarks(t, { onTimeMin: 90, acceptedMin: null, reviewEveryMonths: 5 })).status,
    ).toBe(400);
    expect((await review(t, s.id, { reviewedOn: "2999-01-01" })).status).toBe(400);
    expect((await review(t, s.id, { reviewedOn: "2026-02-30" })).status).toBe(400);
    const other = await setupTenant();
    const theirs = await addSupplier(other, "Theirs");
    expect((await review(t, theirs.id, { reviewedOn: daysAgo(1) })).status).toBe(404);
  });

  it("needs Level 2 + Quality; marks are for admins, reviews for editors, viewers only read", async () => {
    const lower = await setupTenant("owner", "Shop", "level2");
    const ls = await addSupplier(lower, "Acme");
    expect(
      (await setMarks(lower, { onTimeMin: 90, acceptedMin: null, reviewEveryMonths: 12 })).status,
    ).toBe(402);
    expect((await review(lower, ls.id, { reviewedOn: daysAgo(1) })).status).toBe(402);

    const t = await setupTenant();
    const s = await addSupplier(t, "Acme");
    const editor = await createTestUser("Editor");
    const viewer = await createTestUser("Viewer");
    await addToOrg(t.orgId, editor.id, "editor");
    await addToOrg(t.orgId, viewer.id, "viewer");
    const marks = { onTimeMin: 90, acceptedMin: null, reviewEveryMonths: 12 };
    expect((await setMarks(t, marks, editor.id)).status).toBe(403);
    expect((await review(t, s.id, { reviewedOn: daysAgo(1) }, editor.id)).status).toBe(200);
    expect((await review(t, s.id, { reviewedOn: daysAgo(1) }, viewer.id)).status).toBe(403);
    expect((await list(t, viewer.id)).policy.reviewEveryMonths).toBe(12);
  });
});
