// Pricing guards. The margin test fails CI if a plan drops below the 40% floor at full allowance
// (owner, 2026-11-24); the catalog test keeps billing/paddle-catalog.json, which the deploy syncs to
// Paddle (packages/billing/scripts/paddle-catalog.ts), identical to PLAN_LIST. Regenerate it with:
//   UPDATE_PADDLE_CATALOG=1 pnpm exec vitest run --config vitest.unit.config.ts src/shared/plans.test.ts
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  assertPricingBand,
  CLOUDFLARE_HOSTING,
  catalogFromPlans,
  fullMonthlyCost,
  hostingMicros,
} from "@billing";
import { describe, expect, it } from "vitest";
import {
  catalog,
  FAIR_USE_ACTIVE_JOBS,
  PLAN_LIST,
  type Plan,
  PUBLIC_PLANS,
  STORAGE_FEATURE,
} from "./plans";

// PayApps makes no LLM calls. Per active job per month we budget R2 storage for pay-app PDFs and
// backup (~50 MB at $0.015/GB) plus D1 reads/writes: a generous $0.05 job-month.
const PER_JOB_MICROS = 50_000;
const jobs = (p: Plan) => p.maxActiveJobs ?? FAIR_USE_ACTIVE_JOBS;
const cost = (p: Plan, charge: { cents: number; interval: "month" | "year" }) =>
  fullMonthlyCost(
    {
      variableMicros: jobs(p) * PER_JOB_MICROS,
      hostingMicros: hostingMicros(jobs(p), CLOUDFLARE_HOSTING),
    },
    charge,
  ).totalMicros;

const FILE = fileURLToPath(new URL("../../billing/paddle-catalog.json", import.meta.url));
const generated = () =>
  catalogFromPlans(
    { app: "payapps", productName: "PayApps", currency: "USD", taxCategory: "saas" },
    PLAN_LIST,
  );

describe("plans", () => {
  it("every paid plan keeps at least a 40% margin, monthly and annual", () => {
    const checks = assertPricingBand(catalog.purchasable, cost);
    expect(checks.map((c) => `${c.planKey}:${c.interval}`)).toEqual([
      "solo:month",
      "solo:year",
      "crew:month",
      "crew:year",
      "company:month",
      "company:year",
    ]);
  });

  it("limits grow with price and annual is 10% off", () => {
    const [solo, crew, company] = catalog.purchasable;
    expect(solo?.priceCents).toBeLessThan(crew?.priceCents ?? 0);
    expect(crew?.priceCents).toBeLessThan(company?.priceCents ?? 0);
    expect(solo?.maxActiveJobs).toBeLessThan(crew?.maxActiveJobs ?? 0);
    expect(company?.maxActiveJobs).toBeNull();
    expect(solo?.annualPriceCents).toBe(106_900);
  });

  it("never sells the free or complimentary plan", () => {
    expect(catalog.isPurchasable("free")).toBe(false);
    expect(catalog.isPurchasable("comp")).toBe(false);
    expect(generated().plans.map((p) => p.key)).toEqual(["solo", "crew", "company"]);
  });

  it("billing/paddle-catalog.json matches PLAN_LIST (regenerate with UPDATE_PADDLE_CATALOG=1)", () => {
    const want = `${JSON.stringify(generated(), null, 2)}\n`;
    if (process.env.UPDATE_PADDLE_CATALOG === "1") writeFileSync(FILE, want);
    expect(readFileSync(FILE, "utf8")).toBe(want);
  });
  // The plans page sells the feature lines; billing enforces the fields. Nothing tied the two
  // together, so Solo granting 6 jobs while selling 5, or 20 GB sold as 20 / GB bytes, passed every
  // test (red team 2026-11-29: 6 of 8 plans.ts mutants escaped).
  const linesOf = (p: Plan): string[] =>
    p.features.flatMap((f) => {
      const parent = /^Everything in (\w+)$/.exec(f)?.[1];
      const from = parent && PLAN_LIST.find((q) => q.name === parent);
      return from ? linesOf(from) : [f];
    });
  const count = (n: number | null, noun: string) =>
    n === null ? `Unlimited ${noun}s` : `${n} ${noun}${n === 1 ? "" : "s"}`;

  it("each plan's job and user lines are the limits billing enforces", () => {
    for (const p of PLAN_LIST) {
      expect(p.features, p.key).toContain(count(p.maxActiveJobs, "active job"));
      expect(p.features, p.key).toContain(count(p.maxMembers, "user"));
    }
  });

  it("each public plan's storage line is the storage it grants", () => {
    const unit = { MB: 1024 ** 2, GB: 1024 ** 3 } as const;
    for (const p of PUBLIC_PLANS) {
      const lines = p.features.filter((f) => STORAGE_FEATURE.test(f));
      expect(lines, p.key).toHaveLength(1);
      const [, n, u] = /\b(\d+)\s*(MB|GB)\b/.exec(lines[0] ?? "") ?? [];
      expect(Number(n) * unit[u as keyof typeof unit], p.key).toBe(p.attachmentStorageBytes);
    }
  });

  it("a public plan lists lien waivers, QuickBooks and job costing exactly when it grants them", () => {
    const sells = (p: Plan, re: RegExp) => linesOf(p).some((f) => re.test(f));
    for (const p of PUBLIC_PLANS) {
      expect(sells(p, /lien-waiver/i), `${p.key} lienWaivers`).toBe(p.lienWaivers);
      expect(sells(p, /QuickBooks/), `${p.key} quickbooks`).toBe(p.quickbooks);
      expect(sells(p, /^Job costing/), `${p.key} jobCosting`).toBe(p.jobCosting);
    }
  });
});
