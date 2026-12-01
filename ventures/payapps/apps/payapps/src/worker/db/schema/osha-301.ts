// The OSHA 301 Injury and Illness Incident Report kept for a case on the 300 Log
// (src/shared/osha-301.ts has the fields and rules). One report per case, deleted with it. The fields
// are kept as one JSON object: they are only ever read and written whole, for one case at a time.
// Health information about an employee: read and written by editors only, like osha_cases.
import type { Osha301Fields } from "@shared/osha-301";
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, json, updatedAt } from "./_columns";
import { organization } from "./auth";
import { oshaCases } from "./osha";

export const oshaIncidentReports = sqliteTable("osha_incident_reports", {
  caseId: text("case_id")
    .primaryKey()
    .references(() => oshaCases.id, { onDelete: "cascade" }),
  orgId: text("org_id")
    .notNull()
    .references(() => organization.id, { onDelete: "cascade" }),
  fields: json<Osha301Fields>("fields").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
