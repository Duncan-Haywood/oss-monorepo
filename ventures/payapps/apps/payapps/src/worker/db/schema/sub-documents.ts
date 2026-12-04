// Subcontractors' W-9s and licenses (src/shared/sub-documents.ts has the rules): the compliance
// papers other than insurance the contractor collects from its own lower-tier subs. Tenant rows
// keyed by org_id like every other table. A W-9 row keeps no number: the sub's EIN or SSN is never
// stored (the schema refuses one).
import { SUB_DOCUMENT_KINDS } from "@shared/sub-documents";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, updatedAt } from "./_columns";
import { organization, user } from "./auth";

export const subDocuments = sqliteTable(
  "sub_documents",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** The sub-subcontractor's name, as on its subcontract. */
    vendor: text("vendor").notNull(),
    /** Where to ask for it (the sub's office). */
    email: text("email"),
    kind: text("kind", { enum: SUB_DOCUMENT_KINDS }).notNull(),
    /** "Other" kinds' name, or a license's class ("C-10 Electrical"). */
    label: text("label"),
    /** The state (or city, county) a license is for. */
    jurisdiction: text("jurisdiction"),
    /** A license's number; always null for a W-9. */
    number: text("number"),
    /** YYYY-MM-DD the license took effect or the W-9 was signed, or null. */
    effectiveOn: text("effective_on"),
    /** YYYY-MM-DD, or null when it does not expire. */
    expiresOn: text("expires_on"),
    notes: text("notes"),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sub_documents_org_idx").on(t.orgId, t.vendor)],
);
