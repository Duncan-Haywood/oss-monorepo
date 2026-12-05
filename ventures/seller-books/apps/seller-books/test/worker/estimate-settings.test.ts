// The estimated-tax page's own figures saved per shop and tax year: owner and admins only (wages and last
// year's tax are the taxpayer's), this shop's rows only, dollars in and out with cents stored, and part of
// the shop's JSON export.
import { member } from "@worker/db/schema";
import { newId } from "@worker/lib/ids";
import { describe, expect, it } from "vitest";
import { api, createTestUser, json, setupTenant, testDb } from "./helpers";

type Tenant = Awaited<ReturnType<typeof setupTenant>>;
const path = (t: Tenant, year = 2026) =>
  `/api/orgs/${t.orgId}/reports/estimated-tax/settings/${year}`;

interface Saved {
  year: number;
  settings: {
    filing: string;
    wages: number;
    otherIncome: number;
    withholding: number;
    priorYearTax: number | null;
    priorAgiOver150k: boolean;
    priorYearAgi: number | null;
    mileageRate: number | null;
    qbiLossCarryforward: number | null;
    seHealthInsurance: number;
    seRetirement: number;
    paid: number[];
    updatedAt: string;
  } | null;
}

const FIGURES = {
  filing: "mfj",
  wages: 52000.5,
  otherIncome: -310.25,
  withholding: 4100,
  priorYearTax: 6800.1,
  priorAgiOver150k: false,
  priorYearAgi: 162500.75,
  mileageRate: 70,
  qbiLossCarryforward: 1250.5,
  seHealthInsurance: 7210.4,
  seRetirement: 0,
  paid: [1200, 1200.33, 0, 0],
};

async function addMember(t: Tenant, role: "viewer" | "editor" | "admin") {
  const u = await createTestUser();
  await testDb()
    .insert(member)
    .values({ id: newId("mem"), organizationId: t.orgId, userId: u.id, role });
  return u.id;
}

describe("saved estimated-tax figures", () => {
  it("saves, reads back to the cent, replaces and deletes one year's figures", async () => {
    const t = await setupTenant();
    const empty = await json<Saved>(await api(path(t), { as: t.userId }));
    expect(empty).toEqual({ year: 2026, settings: null });

    const put = await api(path(t), { method: "PUT", as: t.userId, json: FIGURES });
    expect(put.status).toBe(200);
    const saved = await json<Saved>(put);
    const { updatedAt, ...rest } = saved.settings ?? { updatedAt: "" };
    expect(rest).toEqual(FIGURES);
    expect(updatedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);

    // Another year is its own row.
    expect((await json<Saved>(await api(path(t, 2025), { as: t.userId }))).settings).toBeNull();

    // A second save replaces the first: still one row for the year.
    const again = await api(path(t), {
      method: "PUT",
      as: t.userId,
      json: {
        ...FIGURES,
        priorYearTax: null,
        mileageRate: null,
        qbiLossCarryforward: undefined,
        paid: [1500, 1500, 1500, 0],
      },
    });
    expect(again.status).toBe(200);
    const read = await json<Saved>(await api(path(t), { as: t.userId }));
    expect(read.settings?.priorYearTax).toBeNull();
    expect(read.settings?.mileageRate).toBeNull();
    // Left out (a page from before the field): null, so the carry-in comes from the books.
    expect(read.settings?.qbiLossCarryforward).toBeNull();
    expect(read.settings?.paid).toEqual([1500, 1500, 1500, 0]);

    // The export carries the year's row, in cents, without the org id.
    const exp = await json<{
      counts: Record<string, number>;
      records: Record<string, Record<string, unknown>[]>;
    }>(await api(`/api/orgs/${t.orgId}/export`, { as: t.userId }));
    expect(exp.counts.estimateSettings).toBe(1);
    expect(exp.records.estimateSettings?.[0]).toMatchObject({
      year: 2026,
      wagesCents: 5200050,
      paidQ3Cents: 150000,
      priorYearAgiCents: 16250075,
    });
    expect(exp.records.estimateSettings?.[0]).not.toHaveProperty("orgId");

    expect((await api(path(t), { method: "DELETE", as: t.userId })).status).toBe(200);
    expect((await json<Saved>(await api(path(t), { as: t.userId }))).settings).toBeNull();
    expect((await api(path(t), { method: "DELETE", as: t.userId })).status).toBe(404);
  });

  it("keeps last year's AGI blank when an older page saves without it, and figures 110% from it", async () => {
    const t = await setupTenant();
    const { priorYearAgi: _, ...older } = FIGURES;
    const put = await api(path(t), { method: "PUT", as: t.userId, json: older });
    expect(put.status).toBe(200);
    expect((await json<Saved>(put)).settings?.priorYearAgi).toBeNull();

    // Last year's tax $6,800.10. AGI $162,500.75 on a joint return is over $150,000: 110% = $7,480.11.
    // The same AGI is under nothing lower, but $80,000 filing separately is over $75,000.
    const prior = async (body: Record<string, unknown>) => {
      const r = await api(`/api/orgs/${t.orgId}/reports/estimated-tax`, {
        method: "POST",
        as: t.userId,
        json: { year: 2026, asOf: "2026-12-31", priorYearTax: 6800.1, ...body },
      });
      expect(r.status).toBe(200);
      return (await json<{ safeHarbor: { prior: number; priorPercent: number } }>(r)).safeHarbor;
    };
    expect(await prior({ filing: "mfj", priorYearAgi: 162500.75 })).toMatchObject({
      prior: 748011,
      priorPercent: 110,
    });
    expect(await prior({ filing: "mfj", priorYearAgi: 80000 })).toMatchObject({ prior: 680010 });
    expect(await prior({ filing: "mfs", priorYearAgi: 80000 })).toMatchObject({ prior: 748011 });
    // No AGI: the checkbox still decides, as before.
    expect(await prior({ priorAgiOver150k: true })).toMatchObject({ priorPercent: 110 });
  });

  it("refuses bad figures", async () => {
    const t = await setupTenant();
    for (const bad of [
      { ...FIGURES, paid: [1, 2, 3] },
      { ...FIGURES, wages: -1 },
      { ...FIGURES, filing: "separate" },
      { ...FIGURES, mileageRate: 900 },
      { ...FIGURES, qbiLossCarryforward: -5 },
      { ...FIGURES, withholding: undefined },
    ]) {
      const res = await api(path(t), { method: "PUT", as: t.userId, json: bad });
      expect(res.status).toBe(400);
    }
    expect((await api(path(t, 1999), { as: t.userId })).status).toBe(400);
  });

  it("saves every Form 1040 filing status and figures the estimate on it", async () => {
    const t = await setupTenant();
    for (const filing of ["mfs", "qss"]) {
      const put = await api(path(t), { method: "PUT", as: t.userId, json: { ...FIGURES, filing } });
      expect(put.status).toBe(200);
      expect((await json<Saved>(put)).settings?.filing).toBe(filing);
    }
    expect(
      (await api(path(t), { method: "PUT", as: t.userId, json: { ...FIGURES, filing: "widow" } }))
        .status,
    ).toBe(400);

    // No sales in the books: the tax is on $60,000 of other income. A qualifying surviving spouse takes
    // the joint standard deduction (32,200): 27,800 taxable at 10% / 12% = 2,480 + 12% x 3,000 = 2,840.
    // A separate return takes 16,100: 43,900 taxable = 1,240 + 12% x 31,500 = 5,020.
    const total = async (filing: string) => {
      const r = await api(`/api/orgs/${t.orgId}/reports/estimated-tax`, {
        method: "POST",
        as: t.userId,
        json: { year: 2026, asOf: "2026-12-31", filing, otherIncome: 60000 },
      });
      expect(r.status).toBe(200);
      const e = await json<{ filing: string; projected: { incomeTax: number } | null }>(r);
      expect(e.filing).toBe(filing);
      return e.projected?.incomeTax;
    };
    expect(await total("qss")).toBe(284_000);
    expect(await total("mfs")).toBe(502_000);
  });

  it("owner and admins only; another shop sees nothing", async () => {
    const t = await setupTenant();
    const other = await setupTenant();
    await api(path(t), { method: "PUT", as: t.userId, json: FIGURES });

    const admin = await addMember(t, "admin");
    expect((await json<Saved>(await api(path(t), { as: admin }))).settings?.wages).toBe(52000.5);

    for (const role of ["editor", "viewer"] as const) {
      const id = await addMember(t, role);
      expect((await api(path(t), { as: id })).status).toBe(403);
      expect((await api(path(t), { method: "PUT", as: id, json: FIGURES })).status).toBe(403);
      expect((await api(path(t), { method: "DELETE", as: id })).status).toBe(403);
    }

    // A member of another shop gets 404 for this one, and its own shop has no figures.
    expect((await api(path(t), { as: other.userId })).status).toBe(404);
    expect((await json<Saved>(await api(path(other), { as: other.userId }))).settings).toBeNull();
  });

  it("the saved mileage rate alone is readable by every member, for the Schedule C page", async () => {
    const t = await setupTenant();
    const other = await setupTenant();
    const rate = (as: string, year = 2026, shop = t) =>
      api(`/api/orgs/${shop.orgId}/reports/mileage-rate/${year}`, { as });

    // Nothing saved: null for anyone in the shop.
    expect(await json(await rate(t.userId))).toEqual({ year: 2026, mileageRate: null });

    await api(path(t), { method: "PUT", as: t.userId, json: FIGURES });
    for (const role of ["admin", "editor", "viewer"] as const) {
      const id = await addMember(t, role);
      const res = await rate(id);
      expect(res.status).toBe(200);
      // The rate and nothing else: no wages, withholding or last year's tax.
      expect(await json(res)).toEqual({ year: 2026, mileageRate: 70 });
      // Another year saved nothing.
      expect(await json(await rate(id, 2025))).toEqual({ year: 2025, mileageRate: null });
    }

    // Saved figures without a rate read as null.
    await api(path(t, 2027), {
      method: "PUT",
      as: t.userId,
      json: { ...FIGURES, mileageRate: null },
    });
    expect(await json(await rate(t.userId, 2027))).toEqual({ year: 2027, mileageRate: null });

    // Another shop's member gets 404, and sees only its own (empty) rate.
    expect((await rate(other.userId)).status).toBe(404);
    expect(await json(await rate(other.userId, 2026, other))).toEqual({
      year: 2026,
      mileageRate: null,
    });
  });
});
