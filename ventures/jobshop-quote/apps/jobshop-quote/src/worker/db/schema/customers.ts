// A customer's saved bill-to and ship-to address (services/customer-addresses.ts,
// shared/customer-address.ts), typed once on a quote and used on every later quote PDF and packing
// slip for that customer. Keyed by the quote's company, whitespace collapsed and lowercased
// (`customerKey`), like `qbo_customer_names`.
import { primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { ts } from "./_columns";
import { organization, user } from "./auth";

export const customerAddresses = sqliteTable(
  "customer_addresses",
  {
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    customerKey: text("customer_key").notNull(),
    /** Address lines joined by "\n" (at most 5 of 70 characters); no company name. */
    billTo: text("bill_to").notNull(),
    /** Same form; "" when deliveries go to the bill-to address. */
    shipTo: text("ship_to").notNull(),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.customerKey] })],
);
