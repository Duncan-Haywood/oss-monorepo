// The zod schemas for one quote line's cost inputs: computeCost (costing.ts) parses with
// costInputsSchema, and the worker validates saved lines with it. Kept apart from costing.ts so a
// browser page that only needs the engine's helpers (cycleText, startsFor, drilledHoleSizes) does
// not download zod: see docs/history/jobshop-quote-schemas-perf-2026-12-01.md.
import { z } from "zod";
import {
  MAX_FALLOUT_BPS,
  MAX_PARTS_PER_STOCK,
  MAX_QUANTITY,
  MAX_QUANTITY_BREAKS,
} from "./costing-limits";

const inches = z.number().positive().max(10_000);

export const blankSchema = z.discriminatedUnion("shape", [
  z.object({ shape: z.literal("rect"), lengthIn: inches, widthIn: inches, thicknessIn: inches }),
  z.object({ shape: z.literal("round"), diameterIn: inches, lengthIn: inches }),
  z.object({ shape: z.literal("weight"), weightLb: z.number().positive().max(100_000) }),
]);
export type Blank = z.infer<typeof blankSchema>;

const cents = z.number().int().min(0).max(1_000_000_000);
const minutes = z.number().min(0).max(100_000);

export const costInputsSchema = z.object({
  quantities: z.array(z.number().int().min(1).max(MAX_QUANTITY)).min(1).max(MAX_QUANTITY_BREAKS),
  /**
   * The shop's material. Null is allowed only with `customerSuppliedMaterial: true`, so a line where
   * nobody chose a material can never price as if material were free.
   */
  customerSuppliedMaterial: z.boolean().default(false),
  material: z
    .object({
      materialId: z.string().min(1),
      blank: blankSchema.nullable().default(null),
      partsPerStock: z.number().int().min(1).max(MAX_PARTS_PER_STOCK).nullable().default(null),
    })
    .nullable(),
  operations: z
    .array(
      z.object({
        machineId: z.string().min(1),
        label: z.string().max(120).default(""),
        /**
         * Null: the Setup box was cleared. Pricing is blocked until a time is typed (0 is allowed:
         * a second operation on a machine already set up), so a cleared box never prices as no setup.
         */
        setupMinutes: minutes.nullable(),
        /**
         * Null: not entered yet. Pricing is blocked until the estimator types a time (0 is allowed
         * for a setup-only operation such as programming or first-article inspection).
         */
        cycleMinutesPerPart: minutes.nullable(),
      }),
    )
    .max(30)
    .default([]),
  /**
   * Expected fallout (scrap parts) in basis points of the parts started: 300 = 3%. Machine time,
   * per-part finishing and material are priced on the starts needed to ship each quantity good.
   * Separate from a material's scrapBps, which is kerf, facing and drop on the blank weight.
   */
  falloutBps: z.number().int().min(0).max(MAX_FALLOUT_BPS).optional(),
  finishing: z
    .array(z.object({ opId: z.string().min(1) }))
    .max(20)
    .default([]),
  extras: z
    .array(
      z.object({
        label: z.string().min(1).max(120),
        perPartCents: cents.default(0),
        lotCents: cents.default(0),
      }),
    )
    .max(20)
    .default([]),
});
export type CostInputs = z.infer<typeof costInputsSchema>;
