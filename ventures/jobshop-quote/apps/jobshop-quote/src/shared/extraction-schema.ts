// The shape the model must answer an RFQ extraction in (worker: services/rfq). Apart from
// extraction.ts so the RFQ page does not download zod for it
// (docs/history/jobshop-quote-schemas-perf-2026-12-01.md).
import { z } from "zod";

const MAX_TEXT = 500;

export const extractedFieldSchema = z.object({
  value: z.string().max(MAX_TEXT).nullable(),
  quote: z.string().max(MAX_TEXT).nullable(),
});
export type ExtractedFieldValue = z.infer<typeof extractedFieldSchema>;

export const llmExtractionSchema = z.object({
  customer: z.object({
    company: extractedFieldSchema,
    contactName: extractedFieldSchema,
    email: extractedFieldSchema,
  }),
  parts: z
    .array(
      z.object({
        partNumber: extractedFieldSchema,
        revision: extractedFieldSchema,
        description: extractedFieldSchema,
        material: extractedFieldSchema,
        quantities: z.object({
          values: z.array(z.number().int().min(1).max(1_000_000)).max(8),
          quote: z.string().max(MAX_TEXT).nullable(),
        }),
        tolerances: extractedFieldSchema,
        finish: extractedFieldSchema,
        /** ISO date YYYY-MM-DD as the RFQ states it; null when no date is given. */
        dueDate: extractedFieldSchema,
      }),
    )
    .max(50),
  /** Information a quote needs that the RFQ does not give (asked of the customer, never guessed). */
  missingInfo: z.array(z.string().max(300)).max(20),
});
export type LlmExtraction = z.infer<typeof llmExtractionSchema>;
