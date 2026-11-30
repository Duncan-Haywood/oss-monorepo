// Product measurement that has to outlive the rows it measures. Not tenant data: no organization id,
// and nothing a user typed.
import { sqliteTable, text } from "drizzle-orm/sqlite-core";
import { ts } from "./_columns";
import { user } from "./auth";

/**
 * When an account first opened the sample workspace (services/orgs/sample.ts). The sample
 * organization itself is deleted when its owner removes it, so "how many sign-ups looked at the sample
 * before creating their own" (services/admin/sample-funnel.ts) cannot be read from organizations alone.
 * One row per account; removed with the account.
 */
export const sampleOpening = sqliteTable("sample_opening", {
  userId: text("user_id")
    .primaryKey()
    .references(() => user.id, { onDelete: "cascade" }),
  openedAt: ts("opened_at").notNull(),
});
