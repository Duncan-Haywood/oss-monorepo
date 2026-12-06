// Request schemas for the first article Form 2 entries, validated by the worker
// (routes/org/work.ts). Kept apart from fai-forms.ts so the browser, which needs only the
// helpers and types, does not download zod (perf, 2026-12-05).

import { z } from "zod";
import { MAX_FORM2_FIELD, MAX_ROWS } from "./fai-forms";

const field = z.string().trim().max(MAX_FORM2_FIELD).optional();

/** Form 2's columns no record can fill: entered on the first article screen. */
export const form2EntrySchema = z
  .object({
    /** Special Process Supplier Code (the customer's approval code for the vendor). */
    supplierCode: field,
    /** Customer Approval Verification: "Yes", "No", "N/A", or a note. */
    approval: field,
    /** Certificate of Conformance Number (the mill certificate or the vendor's cert). */
    certNumber: field,
    /** Functional tests: Functional Test Procedure Number. */
    procedure: field,
    /** Functional tests: Acceptance Report Number. */
    report: field,
  })
  .strict();
export type Form2Entry = z.infer<typeof form2EntrySchema>;

export const form2SaveSchema = z
  .object({
    entries: z
      .record(z.string().min(1).max(400), form2EntrySchema)
      .refine((e) => Object.keys(e).length <= MAX_ROWS, { message: "Too many rows." }),
  })
  .strict();
export type Form2SaveInput = z.infer<typeof form2SaveSchema>;
