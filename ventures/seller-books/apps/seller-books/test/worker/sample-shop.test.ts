// The sample shop: made by the real importers in a separate shop, one per user, flagged on /api/me,
// and inside the Free plan's limits.
import { sampleWindow } from "@shared/sample-shop";
import { describe, expect, it } from "vitest";
import { api, createTestUser, json } from "./helpers";

type Me = { memberships: { orgId: string; orgName: string; sample: boolean }[] };

describe("sample shop", () => {
  it("fills a separate shop through the importers, with sales linked to their items", async () => {
    const userId = (await createTestUser()).id;
    const own = await json<{ orgId: string }>(
      await api("/api/orgs", { method: "POST", as: userId, json: { name: "My real shop" } }),
    );

    const res = await api("/api/orgs/sample", { method: "POST", as: userId });
    expect(res.status).toBe(201);
    const made = await json<{ orgId: string; created: boolean; year: number }>(res);
    expect(made.created).toBe(true);
    expect(made.orgId).not.toBe(own.orgId);
    expect(made.year).toBe(sampleWindow(new Date()).year);

    const me = await json<Me>(await api("/api/me", { as: userId }));
    const flags = Object.fromEntries(me.memberships.map((m) => [m.orgId, m.sample]));
    expect(flags).toEqual({ [own.orgId]: false, [made.orgId]: true });
    expect(me.memberships.find((m) => m.sample)?.orgName).toBe("Sample shop (made-up data)");

    const y = made.year;
    const pnl = await json<{
      total: {
        orders: number;
        ordersWithoutCost: number;
        revenueCents: number;
        feesCents: number;
        postageCents: number;
        cogsCents: number;
        expensesCents: number;
      };
    }>(
      await api(`/api/orgs/${made.orgId}/reports/pnl?from=${y}-01-01&to=${y}-12-31`, {
        as: userId,
      }),
    );
    // Seven sales: item + shipping. Six carry their item's cost by SKU; the cookbook has no SKU.
    expect(pnl.total).toMatchObject({
      orders: 7,
      ordersWithoutCost: 1,
      revenueCents: 42750,
      cogsCents: 5200,
      postageCents: 5555,
      // 7 x 40 cents fixed, 13% of each sale, and the 6.80 Promoted Listings fee.
      feesCents: 280 + 5559 + 680,
      expensesCents: 5648,
    });

    // The checklist is done on the sample, and the seller's own shop is untouched.
    const gs = await json<{ allDone: boolean }>(
      await api(`/api/orgs/${made.orgId}/getting-started`, { as: userId }),
    );
    expect(gs.allDone).toBe(true);
    const ownGs = await json<{ doneCount: number }>(
      await api(`/api/orgs/${own.orgId}/getting-started`, { as: userId }),
    );
    expect(ownGs.doneCount).toBe(0);
  });

  it("is made once per user; deleting it lets the user make it again", async () => {
    const userId = (await createTestUser()).id;
    const first = await json<{ orgId: string }>(
      await api("/api/orgs/sample", { method: "POST", as: userId }),
    );
    const again = await api("/api/orgs/sample", { method: "POST", as: userId });
    expect(again.status).toBe(200);
    expect(await json<{ orgId: string; created: boolean }>(again)).toMatchObject({
      orgId: first.orgId,
      created: false,
    });
    const del = await api(`/api/orgs/${first.orgId}`, {
      method: "DELETE",
      as: userId,
      json: { confirmName: "Sample shop (made-up data)" },
    });
    expect(del.status).toBe(200);
    const remade = await api("/api/orgs/sample", { method: "POST", as: userId });
    expect(remade.status).toBe(201);
    expect((await json<{ orgId: string }>(remade)).orgId).not.toBe(first.orgId);
    // Another user gets their own.
    const other = (await createTestUser()).id;
    const theirs = await json<{ orgId: string }>(
      await api("/api/orgs/sample", { method: "POST", as: other }),
    );
    expect(theirs.orgId).not.toBe(first.orgId);
    expect((await api(`/api/orgs/${first.orgId}/getting-started`, { as: other })).status).toBe(404);
  });

  it("needs a signed-in user who accepted the Terms", async () => {
    expect((await api("/api/orgs/sample", { method: "POST" })).status).toBe(401);
    const userId = (await createTestUser(undefined, { acceptTerms: false })).id;
    const res = await api("/api/orgs/sample", { method: "POST", as: userId });
    expect(res.status).toBeGreaterThanOrEqual(400);
    const me = await json<Me>(await api("/api/me", { as: userId }));
    expect(me.memberships).toEqual([]);
  });
});
