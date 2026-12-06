// Subcontractors' W-9s and licenses (src/shared/sub-documents.ts has the rules): the compliance
// papers other than insurance the contractor collects from its own lower-tier subs. Tenant rows
// keyed by org_id like every other table. A W-9 row keeps no number: the sub's EIN or SSN is never
// stored (the schema refuses one).
import { ATTACHMENT_CATEGORIES } from "@shared/attachments";
import { SUB_DOCUMENT_KINDS } from "@shared/sub-documents";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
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

/**
 * Files kept with a sub's W-9 or license record (the signed W-9, by the contractor's choice; the
 * license card or the board's printout), keys under orgs/{orgId}/sub-documents/{documentId}/.
 * Counted in the company's one storage limit. Deleting the record deletes these rows; the objects
 * are purged by services/sub-document-files.ts.
 */
export const subDocumentFiles = sqliteTable(
  "sub_document_files",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    documentId: text("document_id")
      .notNull()
      .references(() => subDocuments.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    category: text("category", { enum: ATTACHMENT_CATEGORIES }).notNull().default("backup"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("sub_document_files_doc_idx").on(t.orgId, t.documentId),
    uniqueIndex("sub_document_files_key_uq").on(t.r2Key),
  ],
);
