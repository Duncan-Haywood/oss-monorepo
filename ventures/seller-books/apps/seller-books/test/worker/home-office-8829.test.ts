// Schedule C line 30 by Form 8829 (the regular method): the seller's home costs saved with the year's home
// office entry, worked into the worksheet, its CSV and PDF, and back to the simplified method on request.
import { describe, expect, it } from "vitest";
import { api, json, setupTenant } from "./helpers";

type Line = { line: string; label: string; amountCents: number | null; note?: string };
type Ws = {
  lines: Line[];
  warnings: string[];
  homeOffice: { regular?: unknown } | null;
  form8829: {
    line36Cents: number;
    simplifiedCents: number;
    carryoverOperatingCents: number;
    carryoverDepreciationCents: number;
    lines: { line: string; amount: number | null }[];
  } | null;
};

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
const sheet = async (as: string, orgId: string) =>
  json<Ws>(await api(`/api/orgs/${orgId}/reports/schedule-c?year=2026`, { as }));

describe("home office by Form 8829", () => {
  it("saves the home's costs and puts line 36 on line 30, carrying what line 29 cannot take", async () => {
    const { userId, orgId } = await setupTenant();
    const res = await put(userId, orgId, 2026, {
      officeSqft: 200,
      homeSqft: 2000,
      months: [1],
      regular,
    });
    expect(res.status).toBe(200);
    const saved = await json<{ homeOffice: { regular: Record<string, unknown> } }>(res);
    expect(saved.homeOffice.regular).toMatchObject({
      itemizes: true,
      rentCents: 0,
      carryoverOperatingCents: 0,
      depreciation: regular.depreciation,
    });

    // A shop with no sales: line 29 is 0, so only line 14 (10% of an itemizer's $16,000 of mortgage
    // interest and taxes) gets through; the operating costs and depreciation carry to 2027.
    const ws = await sheet(userId, orgId);
    const l30 = ws.lines.find((l) => l.line === "30");
    expect(l30?.label).toMatch(/Form 8829/);
    expect(l30?.amountCents).toBe(160_000);
    expect(l30?.note).toMatch(/10\.00% of the home \(200 of 2000 sq ft\)/);
    expect(ws.form8829?.line36Cents).toBe(160_000);
    // 10% of (1,200 + 800 + 3,600) + 150 direct = $710; ($240,000 × 10%) × 2.564% = $615.36.
    expect(ws.form8829?.carryoverOperatingCents).toBe(71_000);
    expect(ws.form8829?.carryoverDepreciationCents).toBe(61_536);
    expect(ws.warnings.join(" ")).toMatch(/carries to next year/);
    const l31 = ws.lines.find((l) => l.line === "31");
    const l29 = ws.lines.find((l) => l.line === "29");
    expect(l31?.amountCents).toBe((l29?.amountCents ?? 0) - 160_000);

    const csv = await (
      await api(`/api/orgs/${orgId}/reports/schedule-c.csv?year=2026`, { as: userId })
    ).text();
    expect(csv).toMatch(/Form 8829 2026/);
    expect(csv).toMatch(/8829,41,Depreciation percentage,2\.564%/);
    expect(csv).toMatch(/Simplified method for the same space/);
    const pdf = await api(`/api/orgs/${orgId}/reports/schedule-c.pdf?year=2026`, { as: userId });
    expect(pdf.status).toBe(200);

    // Back to the simplified method: the Form 8829 figures go.
    await put(userId, orgId, 2026, { officeSqft: 200, homeSqft: 2000, months: [1, 2] });
    const back = await sheet(userId, orgId);
    expect(back.form8829).toBeNull();
    expect(back.homeOffice).toEqual({ officeSqft: 200, homeSqft: 2000, months: [1, 2] });
    expect(back.lines.find((l) => l.line === "30")?.label).toMatch(/simplified/);
  });

  it("refuses Form 8829 without the whole home, negative costs or a bad month", async () => {
    const { userId, orgId } = await setupTenant();
    const bad = [
      { officeSqft: 200, homeSqft: null, months: [1], regular },
      { officeSqft: 200, homeSqft: 2000, months: [1], regular: { ...regular, rentCents: -1 } },
      {
        officeSqft: 200,
        homeSqft: 2000,
        months: [1],
        regular: { ...regular, depreciation: { ...regular.depreciation, firstUsed: "2022-13" } },
      },
      { officeSqft: 200, homeSqft: 2000, months: [1], regular: { ...regular, itemizes: "yes" } },
    ];
    for (const body of bad) expect((await put(userId, orgId, 2026, body)).status).toBe(400);
  });
});
