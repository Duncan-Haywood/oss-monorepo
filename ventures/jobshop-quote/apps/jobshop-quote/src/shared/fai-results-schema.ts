// Request schema for saving a first article inspection sheet, validated by the worker
// (routes/org/work.ts). Kept apart from fai-results.ts so the browser, which needs only the
// helpers and types, does not download zod (perf, 2026-12-05).

import { z } from "zod";
import { MAX_PARTS } from "./fai-parts";
import {
  CHAR_NO,
  MAX_ADDED_ROWS,
  MAX_ENTRIES,
  MAX_FIELD_LENGTH,
  MAX_REQUIREMENT_LENGTH,
  MAX_RESULT_LENGTH,
  MAX_SAVED_GRIDS,
} from "./fai-results";

const field = z.string().trim().max(MAX_FIELD_LENGTH).optional();
const limit = z.number().finite().min(-1e6).max(1e6).nullable();

export const faiEntrySchema = z
  .object({
    location: field,
    designator: field,
    result: z.string().trim().max(MAX_RESULT_LENGTH).optional(),
    more: z
      .array(z.string().trim().max(MAX_RESULT_LENGTH))
      .max(MAX_PARTS - 1)
      .optional(),
    tooling: field,
    ncr: field,
    partNcr: z.array(z.string().trim().max(MAX_FIELD_LENGTH)).max(MAX_PARTS).optional(),
    notApplicable: z.boolean().optional(),
    at: z
      .object({
        page: z.number().int().min(0).max(999),
        x: z.number().finite().min(-1e5).max(1e5),
        y: z.number().finite().min(-1e5).max(1e5),
      })
      .strict()
      .optional(),
  })
  .strict();

export const faiAddedRowSchema = z
  .object({
    requirement: z.string().trim().min(1).max(MAX_REQUIREMENT_LENGTH),
    lower: limit,
    upper: limit,
    unit: z.string().trim().max(10).nullable(),
    record: z.enum(["value", "accept/reject"]),
  })
  .strict()
  .refine((r) => r.lower === null || r.upper === null || r.lower <= r.upper, {
    message: "The lower limit is above the upper limit.",
  });

const coord = z.number().finite().min(-1e5).max(1e5);
const axisSchema = (label: z.ZodString, max: number) =>
  z
    .object({ labels: z.array(label).min(3).max(max), centres: z.array(coord).min(3).max(max) })
    .strict()
    .refine((a) => a.labels.length === a.centres.length, {
      message: "Each zone label needs its position.",
    });

/** One sheet's zone grid as the browser read it from the border (shared/drawing-zones ZoneGrid). */
export const zoneGridSchema = z
  .object({
    rows: axisSchema(z.string().regex(/^[A-Z]$/), 26),
    cols: axisSchema(z.string().regex(/^[1-9]\d?$/), 50),
  })
  .strict();

export const faiSaveSchema = z
  .object({
    entries: z
      .record(z.string().regex(CHAR_NO), faiEntrySchema)
      .refine((e) => Object.keys(e).length <= MAX_ENTRIES, { message: "Too many rows." }),
    added: z.array(faiAddedRowSchema).max(MAX_ADDED_ROWS),
    /** Serial numbers of the parts inspected on this sheet; none or one means a single part. */
    parts: z.array(z.string().trim().max(MAX_FIELD_LENGTH)).max(MAX_PARTS).optional(),
    /**
     * Zone grids read in the browser from borders whose labels are drawn as lines, by 0-based
     * page ("0" to "9"). Merged over the grids saved before; absent keeps them as they are.
     */
    grids: z
      .record(z.string().regex(/^\d$/), zoneGridSchema)
      .refine((g) => Object.keys(g).length <= MAX_SAVED_GRIDS, { message: "Too many sheets." })
      .optional(),
  })
  .strict();
export type FaiSaveInput = z.infer<typeof faiSaveSchema>;
