// QuickBooks Online (docs/QUICKBOOKS.md): one connected company per shop, the pending "Connect"
// requests, and which won quotes went to QuickBooks as which invoice.

import type { QuoteInvoiceLineDto } from "@shared/api";
import { index, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { cents, createdAt, json, ts, updatedAt } from "./_columns";
import { organization, user } from "./auth";
import { quotes } from "./quotes";

export const qboConnections = sqliteTable("qbo_connections", {
  orgId: text("org_id")
    .primaryKey()
    .references(() => organization.id, { onDelete: "cascade" }),
  realmId: text("realm_id").notNull(),
  /** "sandbox" | "production" | "fake" (tests and the offline demo). */
  environment: text("environment").notNull(),
  /** Intuit's tokens, AES-GCM sealed under QBO_TOKEN_KEY and bound to the org (lib/token-box.ts). */
  tokensEnc: text("tokens_enc").notNull(),
  /** When the refresh token expires (Intuit: about 100 days, renewed on each refresh). */
  refreshExpiresAt: ts("refresh_expires_at").notNull(),
  connectedBy: text("connected_by").references(() => user.id, { onDelete: "set null" }),
  /**
   * The shop's own QuickBooks item for invoice lines (and so the income account they post to),
   * chosen by an admin; null uses "Machined parts". Tied to the company it was chosen in
   * (`invoiceItemRealmId`), so a reconnect to another company falls back to the default.
   */
  invoiceItemId: text("invoice_item_id"),
  invoiceItemName: text("invoice_item_name"),
  invoiceItemRealmId: text("invoice_item_realm_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/**
 * Pending "Connect QuickBooks" requests: the OAuth `state`, stored as a SHA-256 hash, bound to the
 * shop and the admin who started it. Single use; expires after 10 minutes.
 */
export const qboOauthStates = sqliteTable(
  "qbo_oauth_states",
  {
    stateHash: text("state_hash").primaryKey(),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    userId: text("user_id")
      .notNull()
      .references(() => user.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("qbo_oauth_states_org_idx").on(t.orgId)],
);

/** Which won quotes were sent to QuickBooks, as which invoice. One row per quote. */
export const qboQuoteInvoices = sqliteTable(
  "qbo_quote_invoices",
  {
    quoteId: text("quote_id")
      .primaryKey()
      .references(() => quotes.id, { onDelete: "cascade" }),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    realmId: text("realm_id").notNull(),
    invoiceId: text("invoice_id").notNull(),
    docNumber: text("doc_number").notNull(),
    totalCents: cents("total_cents").notNull(),
    /** The lines as billed: quote line, part, quantity and the quoted break's prices. */
    lines: json<QuoteInvoiceLineDto[]>("lines").notNull(),
    sentBy: text("sent_by").references(() => user.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("qbo_quote_invoices_org_idx").on(t.orgId)],
);

/**
 * Which won quotes went into a QuickBooks import file (Online CSV or Desktop IIF), single or batch,
 * so the batch card leaves them unticked and a bookkeeper does not import one twice. One row per
 * quote: a later download replaces it. A download is not proof of an import, so this is a reminder,
 * never a refusal (docs/QUICKBOOKS.md, "Which quotes went into a file").
 */
export const qboFileExports = sqliteTable(
  "qbo_file_exports",
  {
    quoteId: text("quote_id")
      .primaryKey()
      .references(() => quotes.id, { onDelete: "cascade" }),
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    /** "csv" (QuickBooks Online) | "iif" (QuickBooks Desktop). */
    format: text("format").notNull(),
    docNumber: text("doc_number").notNull(),
    totalCents: cents("total_cents").notNull(),
    /** "single" (from the quote page) | "batch" (the quote log's card). */
    source: text("source").notNull(),
    exportedBy: text("exported_by").references(() => user.id, { onDelete: "set null" }),
    exportedAt: ts("exported_at").notNull(),
  },
  (t) => [index("qbo_file_exports_org_idx").on(t.orgId)],
);

/**
 * A customer's name as the shop's QuickBooks spells it, when it differs from the company typed on
 * the quote (docs/QUICKBOOKS.md, "Customer names as your books spell them"). QuickBooks matches a
 * customer by exact name and adds any name it lacks as a new customer, so the name typed once is
 * used for every later import file of that customer, single or batch, Online or Desktop.
 * Keyed by the quote's company, whitespace collapsed and lowercased (`customerKey`).
 */
export const qboCustomerNames = sqliteTable(
  "qbo_customer_names",
  {
    orgId: text("org_id")
      .notNull()
      .references(() => organization.id, { onDelete: "cascade" }),
    customerKey: text("customer_key").notNull(),
    booksName: text("books_name").notNull(),
    updatedBy: text("updated_by").references(() => user.id, { onDelete: "set null" }),
    updatedAt: ts("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.orgId, t.customerKey] })],
);
