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

// One customer spelling merged into another (services/customers.ts, shared/customers.ts): "Beta Inc"
// counted under "Beta Machining" on the Customers page and sharing its saved address, without
// rewriting a quote. Both keys are `customerKey` form. `into_key` is always a final customer (the
// service re-points a chain when it merges), and deleting the row undoes the merge.
export const customerMerges = sqliteTable(
  "customer_merges",
  {
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    fromKey: text("from_key").notNull(),
    intoKey: text("into_key").notNull(),
    mergedBy: text("merged_by").references(() => user.id, { onDelete: "set null" }),
    mergedAt: ts("merged_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.fromKey] })],
);

// A customer's payment terms ("Net 45", "Due on receipt"), saved from the Customers page
// (services/customer-terms.ts, shared/customer-terms.ts). Every QuickBooks invoice to that customer
// starts from them: the due days ("Net 45" is 45) and the Desktop TERMS column. Same key as above.
export const customerTerms = sqliteTable(
  "customer_terms",
  {
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    customerKey: text("customer_key").notNull(),
    /** As the shop's QuickBooks Terms list names them: one line of at most 31 characters. */
    terms: text("terms").notNull(),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.customerKey] })],
);
