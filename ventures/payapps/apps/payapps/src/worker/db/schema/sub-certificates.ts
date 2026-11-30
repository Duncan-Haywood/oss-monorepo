// Sub-subcontractor certificates: the certificates of insurance the contractor collects from its own
// lower-tier subcontractors (src/shared/sub-certificates.ts has the rules). Tenant rows keyed by
// org_id like every other table; a certificate is for one job or, with project_id null, every job.
// Deleting the job deletes the certificates issued for it.
import { INSURANCE_KINDS } from "@shared/insurance";
import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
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
    notes: text("notes"),
    archived: integer("archived", { mode: "boolean" }).notNull().default(false),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("sub_certificates_org_idx").on(t.orgId, t.expiresOn)],
);
