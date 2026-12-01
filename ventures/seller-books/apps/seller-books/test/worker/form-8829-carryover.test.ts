// Form 8829's carryover from an earlier year: last year's lines 43 and 44, worked out from last year's books,
// offered for this year's lines 25 and 31 (services/books/form-8829-carryover.ts, `priorForm8829Carryover`).
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

type Prior = {
  fromYear: number;
  operatingCents: number;
  depreciationCents: number;
  heldThrough: number[];
  mileageRateCents: number | null;
};
type Ws = { warnings: string[]; priorForm8829: Prior | null };

const regular = {
  itemizes: true,
  mortgageInterestCents: 1_200_000,
  realEstateTaxesCents: 400_000,
  insuranceCents: 120_000,
  utilitiesCents: 360_000,
  repairsCents: 80_000,
  directRepairsCents: 15_000,
  depreciation: { basisCents: 30_000_000, landCents: 6_000_000, firstUsed: "2022-03" },
};
const put = (as: string, orgId: string, year: number, body: unknown) =>
  api(`/api/orgs/${orgId}/reports/home-office/${year}`, { method: "PUT", as, json: body });
const sheet = async (as: string, orgId: string, year: number) =>
  json<Ws>(await api(`/api/orgs/${orgId}/reports/schedule-c?year=${year}`, { as }));
const carryNote = (ws: Ws) => ws.warnings.filter((w) => /Form 8829 in the app carries/.test(w));

describe("Form 8829 carryover from last year", () => {
  it("offers last year's lines 43 and 44 and flags lines 25 and 31 that differ", async () => {
    const { userId, orgId } = await setupTenant();
    // 2025, a shop with no sales: line 29 is 0, so $710 of operating costs and $615.36 of depreciation
    // carry (the same figures as home-office-8829.test.ts, a later year at 2.564%).
    expect(
      (await put(userId, orgId, 2025, { officeSqft: 200, homeSqft: 2000, months: [1], regular }))
        .status,
    ).toBe(200);

    // 2026 with no entry yet: the carryover is offered, with no warning on a year that has no home office.
    let ws = await sheet(userId, orgId, 2026);
    expect(ws.priorForm8829).toEqual({
      fromYear: 2025,
      operatingCents: 71_000,
      depreciationCents: 61_536,
      heldThrough: [],
      mileageRateCents: null,
    });
    expect(carryNote(ws)).toEqual([]);

    // 2026 by Form 8829 with lines 25 and 31 left at 0: the worksheet says so.
    await put(userId, orgId, 2026, { officeSqft: 200, homeSqft: 2000, months: [1], regular });
    ws = await sheet(userId, orgId, 2026);
    expect(carryNote(ws).join(" ")).toMatch(
      /2025 Form 8829 in the app carries \$710\.00 \(line 43\) and \$615\.36 \(line 44\), but 2026's lines 25 and 31 are \$0\.00 and \$0\.00/,
    );

    // With last year's figures typed in, nothing to flag; the carryover still reaches line 36's limit.
    await put(userId, orgId, 2026, {
      officeSqft: 200,
      homeSqft: 2000,
      months: [1],
      regular: { ...regular, carryoverOperatingCents: 71_000, carryoverDepreciationCents: 61_536 },
    });
    ws = await sheet(userId, orgId, 2026);
    expect(carryNote(ws)).toEqual([]);

    // 2026 by the simplified method: the carryover waits for the next Form 8829 year.
    await put(userId, orgId, 2026, { officeSqft: 200, homeSqft: 2000, months: [1, 2] });
    ws = await sheet(userId, orgId, 2026);
    expect(carryNote(ws).join(" ")).toMatch(/simplified method cannot use it in 2026; it waits/);

    // ...and 2027 still sees 2025's carryover, held through 2026.
    const next = await sheet(userId, orgId, 2027);
    expect(next.priorForm8829).toMatchObject({ fromYear: 2025, heldThrough: [2026] });
  });

  it("offers nothing after a year with no entry, or when last year carried nothing", async () => {
    const { userId, orgId } = await setupTenant();
    await put(userId, orgId, 2024, { officeSqft: 200, homeSqft: 2000, months: [1], regular });
    // 2025 has no home office entry: the app cannot tell what was filed, so 2026 gets nothing.
    expect((await sheet(userId, orgId, 2026)).priorForm8829).toBeNull();
    // 2024's own carryover shows in 2025.
    expect((await sheet(userId, orgId, 2025)).priorForm8829?.fromYear).toBe(2024);

    // A renter whose costs all fit under the limit carries nothing (no costs entered).
    const t = await setupTenant();
    await put(t.userId, t.orgId, 2025, {
      officeSqft: 200,
      homeSqft: 2000,
      months: [1],
      regular: { itemizes: false },
    });
    expect((await sheet(t.userId, t.orgId, 2026)).priorForm8829).toBeNull();
  });

  it("prices the earlier year's car expense at the rate saved with that year's estimated-tax figures", async () => {
    const t = await setupTenant();
    const post = (p: string, body: unknown) =>
      api(`/api/orgs/${t.orgId}${p}`, { method: "POST", as: t.userId, json: body });
    // 2025: a $1,000 sale, 1,000 business miles, and a renter's $3,600 of utilities with the office at 10%:
    // $360 of operating costs and $615.36 of depreciation (as above) against what the sale leaves.
    expect(
      (await post("/sales", { date: "2025-06-10", title: "Oak dresser", itemCents: 100_000 }))
        .status,
    ).toBe(201);
    expect(
      (await post("/mileage", { date: "2025-06-09", purpose: "Estate sale pickup", miles: 1000 }))
        .status,
    ).toBe(201);
    await put(t.userId, t.orgId, 2025, {
      officeSqft: 200,
      homeSqft: 2000,
      months: [1],
      regular: {
        itemizes: false,
        utilitiesCents: 360_000,
        depreciation: regular.depreciation,
      },
    });

    // No saved rate: 2025's miles at the IRS table's rate, the same figures 2025's own worksheet shows.
    const irs = (await sheet(t.userId, t.orgId, 2026)).priorForm8829;
    const own = await json<{
      form8829: { carryoverOperatingCents: number; carryoverDepreciationCents: number };
    }>(await api(`/api/orgs/${t.orgId}/reports/schedule-c?year=2025`, { as: t.userId }));
    expect(irs).toMatchObject({
      fromYear: 2025,
      operatingCents: own.form8829.carryoverOperatingCents,
      depreciationCents: own.form8829.carryoverDepreciationCents,
      mileageRateCents: null,
    });

    // 20 cents a mile saved with 2025's estimated-tax figures: a $200 car expense leaves $800, enough for
    // the $360 and $440 of the depreciation, so $175.36 carries; the same as 2025's worksheet at 20.
    const settings = await api(`/api/orgs/${t.orgId}/reports/estimated-tax/settings/2025`, {
      method: "PUT",
      as: t.userId,
      json: {
        filing: "single",
        wages: 0,
        otherIncome: 0,
        withholding: 0,
        priorYearTax: null,
        priorAgiOver150k: false,
        mileageRate: 20,
        paid: [0, 0, 0, 0],
      },
    });
    expect(settings.status).toBe(200);
    const saved = await sheet(t.userId, t.orgId, 2026);
    const at20 = await json<{
      form8829: { carryoverOperatingCents: number; carryoverDepreciationCents: number };
    }>(
      await api(`/api/orgs/${t.orgId}/reports/schedule-c?year=2025&mileageRate=20`, {
        as: t.userId,
      }),
    );
    expect(saved.priorForm8829).toEqual({
      fromYear: 2025,
      operatingCents: at20.form8829.carryoverOperatingCents,
      depreciationCents: at20.form8829.carryoverDepreciationCents,
      heldThrough: [],
      mileageRateCents: 20,
    });
    expect(at20.form8829).toMatchObject({
      carryoverOperatingCents: 0,
      carryoverDepreciationCents: 17_536,
    });
    expect(irs?.depreciationCents).toBeGreaterThan(17_536);

    // A 2026 entry with lines 25 and 31 left at 0: the note names the rate behind the figures.
    await put(t.userId, t.orgId, 2026, {
      officeSqft: 200,
      homeSqft: 2000,
      months: [1],
      regular: { itemizes: false },
    });
    expect(carryNote(await sheet(t.userId, t.orgId, 2026)).join(" ")).toMatch(
      /carries \$0\.00 \(line 43\) and \$175\.36 \(line 44\) \(its car expense at the 20 cents a mile saved with your 2025 estimated-tax figures\)/,
    );
  });

  it("does not read another shop's Form 8829", async () => {
    const a = await setupTenant();
    const b = await setupTenant();
    await put(a.userId, a.orgId, 2025, { officeSqft: 200, homeSqft: 2000, months: [1], regular });
    expect((await sheet(b.userId, b.orgId, 2026)).priorForm8829).toBeNull();
  });
});
