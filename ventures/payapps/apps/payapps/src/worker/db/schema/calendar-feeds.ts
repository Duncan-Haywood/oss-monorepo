// Deadline calendar feeds (services/payapps/calendar-feed.ts, src/shared/deadline-calendar.ts). One
// row per member who made a subscription link for a company; no row means no feed. The link's token
// is the credential a calendar app sends (it cannot sign in), so only its SHA-256 is kept. Tenant
// table keyed by org_id with ON DELETE CASCADE, like the digest subscriptions; removing the user or
// the company removes the row, and the feed also answers 404 once the user is no longer a member.
import { integer, primaryKey, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createdAt } from "./_columns";
import { organization, user } from "./auth";

export const calendarFeeds = sqliteTable(
  "calendar_feeds",
  {
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    /** Hex SHA-256 of the link's token; the token itself is shown once, when the link is made. */
    tokenHash: text("token_hash").notNull(),
    /** When a calendar app last fetched the feed (at most one write an hour). */
    lastFetchedAt: integer("last_fetched_at", { mode: "timestamp_ms" }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.orgId, t.userId] }),
    uniqueIndex("calendar_feeds_token_uq").on(t.tokenHash),
  ],
);
