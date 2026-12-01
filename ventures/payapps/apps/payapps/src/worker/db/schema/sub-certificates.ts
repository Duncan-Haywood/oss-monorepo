// Sub-subcontractor certificates: the certificates of insurance the contractor collects from its own
// lower-tier subcontractors (src/shared/sub-certificates.ts has the rules). Tenant rows keyed by
// org_id like every other table; a certificate is for one job or, with project_id null, every job.
// Deleting the job deletes the certificates issued for it.
import { ATTACHMENT_CATEGORIES } from "@shared/attachments";
import { INSURANCE_KINDS } from "@shared/insurance";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createdAt, updatedAt } from "./_columns";
import { organization, user } from "./auth";
import { projects } from "./payapps";

export const subCertificates = sqliteTable(
  "sub_certificates",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** The sub-subcontractor's name, as on its subcontract. */
    vendor: text("vendor").notNull(),
    /** Where to ask for a renewal (the sub's office or its insurance agent). */
    email: text("email"),
    kind: text("kind", { enum: INSURANCE_KINDS }).notNull(),
    label: text("label"),
    carrier: text("carrier"),
    policyNumber: text("policy_number"),
    projectId: text("project_id").references(() => projects.id, { onDelete: "cascade" }),
    /** YYYY-MM-DD, or null when not typed. */
    effectiveOn: text("effective_on"),
    /** YYYY-MM-DD. */
    expiresOn: text("expires_on").notNull(),
    additionalInsured: integer("additional_insured", { mode: "boolean" }).notNull().default(false),
    waiverOfSubrogation: integer("waiver_of_subrogation", { mode: "boolean" })
      .notNull()
      .default(false),
    /** The limits the certificate shows in cents, or null when not typed (migration 0123). */
    eachOccurrenceCents: integer("each_occurrence_cents"),
    aggregateCents: integer("aggregate_cents"),
    primaryNoncontributory: integer("primary_noncontributory", { mode: "boolean" })
      .notNull()
      .default(false),
    notes: text("notes"),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sub_certificates_org_idx").on(t.orgId, t.expiresOn)],
);

/**
 * Files kept with a sub's certificate (the ACORD 25 PDF the sub's agent sent, its endorsements),
 * keys under orgs/{orgId}/sub-insurance/{certificateId}/. Counted in the company's one storage limit.
 * Deleting the certificate (or the job it was issued for) deletes these rows; the objects are purged
 * by services/sub-certificate-files.ts.
 */
export const subCertificateFiles = sqliteTable(
  "sub_certificate_files",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    certificateId: text("certificate_id")
      .notNull()
      .references(() => subCertificates.id, { onDelete: "cascade" }),
    r2Key: text("r2_key").notNull(),
    fileName: text("file_name").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    category: text("category", { enum: ATTACHMENT_CATEGORIES }).notNull().default("backup"),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("sub_certificate_files_cert_idx").on(t.orgId, t.certificateId),
    uniqueIndex("sub_certificate_files_key_uq").on(t.r2Key),
  ],
);
