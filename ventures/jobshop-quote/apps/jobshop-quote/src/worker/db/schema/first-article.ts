// First article results (shared/fai-results.ts): what the inspector entered against one drawing's
// drafted Form 3 list, one row per drawing file. The draft itself is not stored: it is read again
// from the file's text each time (deterministic, so the characteristic numbers stay the same), and
// the entries are keyed by those numbers.

import type { SavedGrids } from "@shared/drawing-zones";
import type { Form2Entry } from "@shared/fai-forms";
import type { FaiAddedRow, FaiEntry } from "@shared/fai-results";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { json, updatedAt } from "./_columns";
import { organization, user } from "./auth";
import { rfqFiles, rfqs } from "./rfqs";

export const faiInspections = sqliteTable("fai_inspections", {
  fileId: text("file_id")
    .primaryKey()
    .references(() => rfqFiles.id, { onDelete: "cascade" }),
  orgId: text("org_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  rfqId: text("rfq_id")
    .notNull()
    .references(() => rfqs.id, { onDelete: "cascade" }),
  /** The inspector's entries per characteristic number ("3", "4.2", or an added row's number). */
  entries: json<Record<string, FaiEntry>>("entries").notNull().default({}),
  /** Characteristics the draft missed, numbered after its rows (shared/fai-results addedNumbers). */
  added: json<FaiAddedRow[]>("added").notNull().default([]),
  /**
   * Serial numbers of the parts inspected on this sheet (shared/fai-results MAX_PARTS); empty or
   * one means a single part. Parts 2 on keep their results in each entry's `more`.
   */
  parts: json<string[]>("parts").notNull().default([]),
  /**
   * Zone grids read in the inspector's browser by OCR, by 0-based page, for sheets whose border
   * labels are drawn as lines (shared/drawing-zones SavedGrids); the text layer's own grid wins.
   */
  grids: json<SavedGrids>("grids").notNull().default({}),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

/**
 * First article, part 2b: what the quality person entered on Form 2 for one drawing (supplier
 * codes, approval, certificate numbers, test procedure and report numbers), keyed by the drafted
 * row's kind, name and specification (shared/fai-forms form2Key). Kept apart from the Form 3
 * entries so either save leaves the other alone.
 */
export const faiForm2 = sqliteTable("fai_form2", {
  fileId: text("file_id")
    .primaryKey()
    .references(() => rfqFiles.id, { onDelete: "cascade" }),
  orgId: text("org_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  rfqId: text("rfq_id")
    .notNull()
    .references(() => rfqs.id, { onDelete: "cascade" }),
  entries: json<Record<string, Form2Entry>>("entries").notNull().default({}),
  updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});
