// OSHA injury and illness records (src/shared/osha-log.ts has the rules): one 300 Log per company,
// every job's cases on it (short-term sites may share a log, 29 CFR 1904.30(b)(1)), and the yearly
// facts the 300A summary needs. The rows hold health information about employees: tenant rows keyed by
// org_id like every other table, read and written by editors only.
import { OSHA_CASE_TYPES, OSHA_OUTCOMES, OSHA_PRIVACY_REASONS } from "@shared/osha-log";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, updatedAt } from "./_columns";
import { organization, user } from "./auth";
import { projects } from "./payapps";

export const oshaCases = sqliteTable(
  "osha_cases",
  {
    id: text("id").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** The job it happened on, when it happened on one. */
    projectId: text("project_id").references(() => projects.id, { onDelete: "set null" }),
    caseNumber: text("case_number").notNull(),
    employeeName: text("employee_name").notNull(),
    jobTitle: text("job_title"),
    /** YYYY-MM-DD; the case belongs to this day's year. */
    occurredOn: text("occurred_on").notNull(),
    location: text("location"),
    description: text("description").notNull(),
    outcome: text("outcome", { enum: OSHA_OUTCOMES }).notNull(),
    daysAway: integer("days_away").notNull().default(0),
    daysRestricted: integer("days_restricted").notNull().default(0),
    caseType: text("case_type", { enum: OSHA_CASE_TYPES }).notNull(),
    privacyReason: text("privacy_reason", { enum: OSHA_PRIVACY_REASONS }),
    createdBy: text("created_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("osha_cases_org_idx").on(t.orgId, t.occurredOn)],
);

/** One row per company and year: what the 300A asks besides the column totals. */
export const oshaYears = sqliteTable(
  "osha_years",
  {
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    year: integer("year").notNull(),
    establishmentName: text("establishment_name"),
    establishmentAddress: text("establishment_address"),
    /** The address in the parts OSHA's file upload asks (osha-ita.ts); the line above joins them. */
    establishmentStreet: text("establishment_street"),
    establishmentCity: text("establishment_city"),
    establishmentState: text("establishment_state"),
    establishmentZip: text("establishment_zip"),
    naics: text("naics"),
    /** The most employees at any one time in the year. */
    peakEmployees: integer("peak_employees"),
    averageEmployees: integer("average_employees"),
    hoursWorked: integer("hours_worked"),
    certifiedBy: text("certified_by"),
    certifiedTitle: text("certified_title"),
    /** YYYY-MM-DD. */
    certifiedOn: text("certified_on"),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.year] })],
);
