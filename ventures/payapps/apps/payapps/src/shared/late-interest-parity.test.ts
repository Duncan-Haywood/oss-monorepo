// The paid product's late-interest presets (late-interest.ts) were copied from the free prompt
// payment calculator (ventures/pay-app-guides/calc.mjs, PROMPT_PAY), and its comment says so. A
// red-team run on 2026-11-29 changed Virginia's preset from 1% to 1.01% a month and every test
// still passed: nothing tied the two tables together, so a typo in either copy would bill a
// contractor's GC the wrong interest. This holds each preset to its row and the two interest
// formulas to each other on a grid of dates that crosses months 10 to 12 (a mis-sliced month digit
// read "11" as "1", and no test used a two-digit month).
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LATE_INTEREST_PRESETS, lateInterest } from "./late-interest";

// calc.mjs is plain JavaScript with no types; this is the slice of it the grid reads.
interface PromptPayRow {
  state: string;
  law: string;
  days: number;
  rate: number | null;
  per: "month" | "year";
  method: "prorata" | "fraction";
  url: string;
}
interface FreeCalc {
  PROMPT_PAY: Record<string, PromptPayRow>;
  promptPayInterest(input: Record<string, unknown>): {
    errors: string[];
    due?: string;
    daysLate?: number;
    interest?: number;
  };
}
const CALC = new URL("../../../../../pay-app-guides/calc.mjs", import.meta.url);
// Same rule as lien-deadline-parity.test.ts: the deploy workflow checks out ventures/payapps alone,
// so the grid skips there; anywhere else a missing calc.mjs is an error, not a skip.
const inDeploy = (process.env.GITHUB_WORKFLOW ?? "").endsWith("-deploy");
const present = existsSync(fileURLToPath(CALC));
if (!present && !inDeploy)
  throw new Error(`late-interest parity: ${fileURLToPath(CALC)} not found`);
const calc = present ? ((await import(/* @vite-ignore */ CALC.href)) as FreeCalc) : null;
const absent: FreeCalc = { PROMPT_PAY: {}, promptPayInterest: () => ({ errors: ["absent"] }) };
const { PROMPT_PAY, promptPayInterest } = calc ?? absent;

// Kansas counts business days, which the free calculator cannot (its comment says so), so it is
// the one preset with no row there.
const PAID_ONLY = new Set(["ks"]);

describe.skipIf(!calc)("late-interest presets match the free calculator", () => {
  it("every preset but Kansas has a row, and every row with a confirmed rate has a preset", () => {
    const presetKeys = new Set(LATE_INTEREST_PRESETS.map((p) => p.key));
    for (const key of presetKeys)
      if (!PAID_ONLY.has(key)) expect(PROMPT_PAY[key], key).toBeDefined();
    for (const [key, row] of Object.entries(PROMPT_PAY)) {
      if (row.rate !== null) expect(presetKeys.has(key), key).toBe(true);
    }
  });

  for (const p of LATE_INTEREST_PRESETS.filter((x) => !PAID_ONLY.has(x.key))) {
    it(`${p.key}: same rate, period, method, days and source link`, () => {
      const row = PROMPT_PAY[p.key];
      if (!row) throw new Error(`no PROMPT_PAY row for ${p.key}`);
      expect(row.rate).not.toBeNull();
      expect(p.bps).toBe(Math.round((row.rate ?? 0) * 10_000));
      expect(p.per).toBe(row.per);
      expect(p.method).toBe(row.method);
      expect(p.days).toBe(row.days);
      expect(p.url).toBe(row.url);
    });

    it(`${p.key}: same interest on a grid of dates (no payments)`, () => {
      const diffs: string[] = [];
      for (const received of ["2026-01-20", "2026-09-28", "2026-10-15", "2026-11-30"]) {
        for (const paid of ["2026-10-05", "2026-11-11", "2026-12-24", "2027-02-01", "2027-11-30"]) {
          const free = promptPayInterest({
            amount: "12345.67",
            received,
            paid,
            days: String(p.days),
            rate: String(p.bps / 100), // a percent, as the page fills it
            per: p.per,
            method: p.method,
          });
          expect(free.errors).toEqual([]);
          const terms = { bps: p.bps, per: p.per, method: p.method, source: null };
          const ours = lateInterest(terms, free.due ?? null, 1_234_567, [], paid);
          if (ours?.daysLate !== free.daysLate || ours?.interestCents !== free.interest) {
            diffs.push(
              `${received} -> ${paid}: free ${free.daysLate}d ${free.interest}c, paid ${ours?.daysLate}d ${ours?.interestCents}c`,
            );
          }
        }
      }
      expect(diffs).toEqual([]);
    });
  }
});
