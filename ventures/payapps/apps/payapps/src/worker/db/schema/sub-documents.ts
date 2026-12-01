// Subcontractors' W-9s and licenses (src/shared/sub-documents.ts has the rules): the papers other
// than insurance a contractor collects from its own lower-tier subs. Tenant rows keyed by org_id.
// A W-9 keeps the date it was signed or received, never the taxpayer identification number.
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
    /** Where to ask for a renewal. */
    email: text("email"),
    kind: text("kind", { enum: SUB_DOCUMENT_KINDS }).notNull(),
    /** License name or class ("C-10 Electrical"); null for a W-9. */
    label: text("label"),
    /** License number; always null for a W-9. */
    number: text("number"),
    /** The state or board that issued a license. */
    jurisdiction: text("jurisdiction"),
    /** YYYY-MM-DD: the date a W-9 was signed or received, or a license issued. */
    receivedOn: text("received_on"),
    /** YYYY-MM-DD, or null (always null for a W-9). */
    expiresOn: text("expires_on"),
    notes: text("notes"),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sub_documents_org_idx").on(t.orgId, t.vendor)],
);
