// The pricing page must show what the app sells. Reads the app's catalog as text (the app's file
// imports packages/billing, which this site does not build against) and compares each plan.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PLANS } from "@shared/plans";
import { describe, expect, it } from "vitest";

const APP_PLANS = fileURLToPath(new URL("../../../payapps/src/shared/plans.ts", import.meta.url));
const BILLING_PRICING = fileURLToPath(
  new URL("../../../../packages/billing/src/pricing.ts", import.meta.url),
);

interface AppPlan {
  key: string;
  name: string;
  priceCents: number;
  maxActiveJobs: number | null;
  maxMembers: number | null;
  storageBytes: number;
}

const num = (s: string) => Number(s.replace(/_/g, ""));

function parseAppPlans(src: string): AppPlan[] {
  const list = src.slice(src.indexOf("export const PLAN_LIST"));
  const blocks = list.split(/\n\s*\{\n/).slice(1);
  return blocks.flatMap((b) => {
    const key = /key: "([a-z]+)"/.exec(b)?.[1];
    const name = /name: "([^"]+)"/.exec(b)?.[1];
    const price = /priceCents: ([\d_]+)/.exec(b)?.[1];
    const jobs = /maxActiveJobs: (null|[\d_]+)/.exec(b)?.[1];
    const members = /maxMembers: (null|[\d_]+)/.exec(b)?.[1];
    const storage = /attachmentStorageBytes: ([\d_]+) \* (MB|GB)/.exec(b);
    if (!key || !name || !price || !jobs || !members || !storage) return [];
    const unit = storage[2] === "GB" ? 1024 ** 3 : 1024 ** 2;
    return [
      {
        key,
        name,
        priceCents: num(price),
        maxActiveJobs: jobs === "null" ? null : num(jobs),
        maxMembers: members === "null" ? null : num(members),
        storageBytes: num(storage[1] ?? "0") * unit,
      },
    ];
  });
}

describe("pricing page matches the app's plans", () => {
  const app = parseAppPlans(readFileSync(APP_PLANS, "utf8"));

  it("parses the app's catalog", () => {
    expect(app.map((p) => p.key)).toEqual(
      expect.arrayContaining(["free", "solo", "crew", "company"]),
    );
  });

  it("shows every plan the app offers, with the same price and limits", () => {
    const shown = app.filter((p) => p.key !== "comp");
    expect(PLANS.map((p) => p.key)).toEqual(shown.map((p) => p.key));
    for (const a of shown) {
      const s = PLANS.find((p) => p.key === a.key);
      expect(s, a.key).toBeDefined();
      expect(s?.name, a.key).toBe(a.name);
      expect(s?.priceCents, a.key).toBe(a.priceCents);
      expect(s?.activeJobs, a.key).toBe(a.maxActiveJobs);
      expect(s?.seats, a.key).toBe(a.maxMembers);
      expect((s?.storageMb ?? 0) * 1024 ** 2, a.key).toBe(a.storageBytes);
    }
  });

  it("shows the app's annual prices (packages/billing's annualPriceFor)", () => {
    const pricing = readFileSync(BILLING_PRICING, "utf8");
    const discount = Number(/ANNUAL_DISCOUNT = ([\d.]+)/.exec(pricing)?.[1]);
    expect(discount).toBeGreaterThan(0);
    for (const p of PLANS) {
      const want =
        p.priceCents > 0 ? Math.round((p.priceCents * 12 * (1 - discount)) / 100) * 100 : null;
      expect(p.annualPriceCents, p.key).toBe(want);
    }
  });
  // The app grants lien waivers, QuickBooks and job costing per plan (billing.ts gates on the
  // flags); the pricing page must sell each on the plans that get it and no other
  // (red team 2026-11-29: the sync covered prices and limits, not these).
  it("sells lien waivers, QuickBooks and job costing on exactly the plans the app grants them", () => {
    const src = readFileSync(APP_PLANS, "utf8");
    const blocks = src
      .slice(src.indexOf("export const PLAN_LIST"))
      .split(/\n\s*\{\n/)
      .slice(1);
    const flag = (key: string, name: string) => {
      const b = blocks.find((x) => x.includes(`key: "${key}"`)) ?? "";
      const v = new RegExp(`${name}: (true|false)`).exec(b)?.[1];
      expect(v, `${key} ${name}`).toBeDefined();
      return v === "true";
    };
    const linesOf = (key: string): string[] =>
      (PLANS.find((p) => p.key === key)?.features ?? []).flatMap((f) => {
        const parent = /^Everything in (\w+)$/.exec(f)?.[1];
        const from = parent && PLANS.find((p) => p.name === parent);
        return from ? linesOf(from.key) : [f];
      });
    for (const p of PLANS) {
      const lines = linesOf(p.key);
      expect(
        lines.some((f) => /lien waiver/i.test(f)),
        `${p.key} lien`,
      ).toBe(flag(p.key, "lienWaivers"));
      expect(
        lines.some((f) => /QuickBooks/.test(f)),
        `${p.key} qbo`,
      ).toBe(flag(p.key, "quickbooks"));
      expect(
        lines.some((f) => /^Job cost/.test(f)),
        `${p.key} job cost`,
      ).toBe(flag(p.key, "jobCosting"));
    }
  });
});
