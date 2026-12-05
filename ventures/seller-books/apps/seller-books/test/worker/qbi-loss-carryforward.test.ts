// A qualified business loss carried into the year (Form 8995 line 3): worked out from the shop's earlier
// books when the seller types nothing (services/books/qbi-carryforward.ts, `priorQbiLoss`), their own figure
// when they do, and nothing from another shop's books.
import { member } from "@worker/db/schema";
import { describe, expect, it } from "vitest";
import { api, createTestUser, json, setupTenant, testDb } from "./helpers";

type Est = {
  projected: {
    qbi: number;
    qbiDeduction: number;
    qbiLossUsed: number;
    qbiLossCarriedOut: number;
  } | null;
  qbiLossCarryIn: {
    cents: number;
    source: "typed" | "books";
    years: { year: number; qbiCents: number; carryInCents: number; carryOutCents: number }[];
  };
  warnings: string[];
};

const estimate = async (as: string, orgId: string, extra: Record<string, unknown> = {}) =>
  json<Est>(
    await api(`/api/orgs/${orgId}/reports/estimated-tax`, {
      method: "POST",
      as,
      // W-2 wages so the 20% of taxable income cap does not bind and the carryforward shows in the deduction.
      json: { year: 2026, asOf: "2026-12-31", wages: 60000, ...extra },
    }),
  );

async function lossIn2025AndSaleIn2026(userId: string, orgId: string) {
  // 2025: $3,000 of supplies and no sales, a $3,000 loss (no self-employment tax on a loss).
  const exp = await api(`/api/orgs/${orgId}/expenses`, {
    method: "POST",
    as: userId,
    json: { date: "2025-06-02", category: "supplies", amountCents: 300000, vendor: "Uline" },
  });
  expect(exp.status).toBe(201);
  // 2026: one $20,000 sale with no cost.
  const sale = await api(`/api/orgs/${orgId}/sales`, {
    method: "POST",
    as: userId,
    json: { date: "2026-02-10", title: "Mid-century credenza lot", itemCents: 2_000_000 },
  });
  expect(sale.status).toBe(201);
}

describe("QBI loss carried in", () => {
  it("carries last year's loss from the books, and the seller's own figure replaces it", async () => {
    const { userId, orgId } = await setupTenant();
    await lossIn2025AndSaleIn2026(userId, orgId);

    const books = await estimate(userId, orgId);
    expect(books.qbiLossCarryIn.source).toBe("books");
    expect(books.qbiLossCarryIn.cents).toBe(300000);
    expect(books.qbiLossCarryIn.years.at(-1)).toEqual({
      year: 2025,
      qbiCents: -300000,
      carryInCents: 0,
      carryOutCents: 300000,
    });
    expect(books.projected?.qbiLossUsed).toBe(300000);
    expect(books.projected?.qbiLossCarriedOut).toBe(0);
    expect(books.warnings.join(" ")).toMatch(
      /A qualified business loss of \$3,000\.00 carries into 2026 \(Form 8995 line 3\), worked out from this shop's books for 2021 to 2025 \(a loss in 2025\)/,
    );

    // Typed 0 (the return showed none): nothing carried, and the deduction is 20% of $3,000 higher.
    const none = await estimate(userId, orgId, { qbiLossCarryforward: 0 });
    expect(none.qbiLossCarryIn).toMatchObject({ cents: 0, source: "typed" });
    expect(none.projected?.qbiLossUsed).toBe(0);
    expect((none.projected?.qbiDeduction ?? 0) - (books.projected?.qbiDeduction ?? 0)).toBe(60000);
    expect(none.warnings.join(" ")).not.toMatch(/carries into 2026/);

    // A carry-in saved with 2025's figures is the start of the chain: $1,000 + 2025's $3,000 loss.
    const put = await api(`/api/orgs/${orgId}/reports/estimated-tax/settings/2025`, {
      method: "PUT",
      as: userId,
      json: {
        filing: "single",
        wages: 0,
        otherIncome: 0,
        withholding: 0,
        priorYearTax: null,
        priorAgiOver150k: false,
        mileageRate: null,
        qbiLossCarryforward: 1000,
        paid: [0, 0, 0, 0],
      },
    });
    expect(put.status).toBe(200);
    const chained = await estimate(userId, orgId);
    expect(chained.qbiLossCarryIn.cents).toBe(400000);
    expect(chained.qbiLossCarryIn.years).toEqual([
      { year: 2025, qbiCents: -300000, carryInCents: 100000, carryOutCents: 400000 },
    ]);
    expect(chained.warnings.join(" ")).toMatch(
      /starting from the \$1,000\.00 you entered for 2025/,
    );
  });

  it("carries a loss larger than this year's QBI on to next year", async () => {
    const { userId, orgId } = await setupTenant();
    await lossIn2025AndSaleIn2026(userId, orgId);
    const big = await estimate(userId, orgId, { qbiLossCarryforward: 50000 });
    expect(big.projected?.qbiDeduction).toBe(0);
    const qbi = big.projected?.qbi ?? 0;
    expect(big.projected?.qbiLossUsed).toBe(qbi);
    expect(big.projected?.qbiLossCarriedOut).toBe(5_000_000 - qbi);
    expect(big.warnings.join(" ")).toMatch(/rest carries to next year \(Form 8995 line 16\)/);
  });

  it("never reads another shop's books", async () => {
    const a = await setupTenant();
    await lossIn2025AndSaleIn2026(a.userId, a.orgId);
    const b = await setupTenant();
    const other = await estimate(b.userId, b.orgId);
    expect(other.qbiLossCarryIn).toMatchObject({ cents: 0, source: "books" });
    // And a cannot read b's estimate at all.
    const cross = await api(`/api/orgs/${b.orgId}/reports/estimated-tax`, {
      method: "POST",
      as: a.userId,
      json: { year: 2026 },
    });
    expect([403, 404]).toContain(cross.status);
  });
});

describe("QBI loss on the Schedule C worksheet (Form 8995)", () => {
  type Ws = {
    form8995: {
      lines: { line: string; amountCents: number; note?: string }[];
      source: string;
      savedFigures: boolean;
    };
  };
  const worksheet = async (as: string, orgId: string) =>
    json<Ws>(await api(`/api/orgs/${orgId}/reports/schedule-c?year=2026`, { as }));
  const lines = (w: Ws) => Object.fromEntries(w.form8995.lines.map((l) => [l.line, l.amountCents]));

  it("shows lines 2, 3, 4 and 16, in the JSON, the CSV and the PDF", async () => {
    const { userId, orgId } = await setupTenant();
    await lossIn2025AndSaleIn2026(userId, orgId);
    const w = await worksheet(userId, orgId);
    expect(w.form8995.source).toBe("books");
    const l = lines(w);
    // $20,000 profit; SE tax on $18,470 net earnings is $2,825.91, half of it $1,412.96 (rounded).
    expect(l["3"]).toBe(-300000);
    expect(l["4"]).toBe((l["2"] ?? 0) - 300000);
    expect(l["16"]).toBe(0);
    expect(l["2"]).toBeGreaterThan(1_800_000);
    expect(l["2"]).toBeLessThan(2_000_000);

    const csv = await (
      await api(`/api/orgs/${orgId}/reports/schedule-c.csv?year=2026`, { as: userId })
    ).text();
    expect(csv).toMatch(/Form 8995 2026/);
    expect(csv).toMatch(/8995,3,Qualified business loss carried in from earlier years,-3000\.00/);
    const pdf = await api(`/api/orgs/${orgId}/reports/schedule-c.pdf?year=2026`, { as: userId });
    expect(pdf.status).toBe(200);
  });

  it("leaves the owner's saved figures out for a viewer, on the worksheet and the estimate", async () => {
    const { userId, orgId } = await setupTenant();
    await lossIn2025AndSaleIn2026(userId, orgId);
    // The owner saves a typed carry-in for 2026 that the books could not know.
    const put = await api(`/api/orgs/${orgId}/reports/estimated-tax/settings/2026`, {
      method: "PUT",
      as: userId,
      json: {
        filing: "single",
        wages: 0,
        otherIncome: 0,
        withholding: 0,
        priorYearTax: null,
        priorAgiOver150k: false,
        mileageRate: null,
        qbiLossCarryforward: 7777,
        paid: [0, 0, 0, 0],
      },
    });
    expect(put.status).toBe(200);
    expect(lines(await worksheet(userId, orgId))["3"]).toBe(-777700);

    const viewer = await createTestUser();
    await testDb()
      .insert(member)
      .values({
        id: `mem_v_${viewer.id}`,
        organizationId: orgId,
        userId: viewer.id,
        role: "viewer",
      });
    const seen = await worksheet(viewer.id, orgId);
    expect(seen.form8995.savedFigures).toBe(false);
    expect(lines(seen)["3"]).toBe(-300000);
    expect(JSON.stringify(seen)).not.toMatch(/7,?777/);

    // A carry-in saved for 2025 is not read into a viewer's 2026 estimate either.
    await api(`/api/orgs/${orgId}/reports/estimated-tax/settings/2025`, {
      method: "PUT",
      as: userId,
      json: {
        filing: "single",
        wages: 0,
        otherIncome: 0,
        withholding: 0,
        priorYearTax: null,
        priorAgiOver150k: false,
        mileageRate: null,
        qbiLossCarryforward: 1000,
        paid: [0, 0, 0, 0],
      },
    });
    expect((await estimate(userId, orgId)).qbiLossCarryIn.cents).toBe(400000);
    const est = await estimate(viewer.id, orgId);
    expect(est.qbiLossCarryIn.cents).toBe(300000);
    expect(est.warnings.join(" ")).toMatch(/seen only by owners and admins/);
  });
});
