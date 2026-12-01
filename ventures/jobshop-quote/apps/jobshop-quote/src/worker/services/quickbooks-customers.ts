// Customer names as the shop's QuickBooks spells them (docs/QUICKBOOKS.md, "Customer names as your
// books spell them"). QuickBooks, Online and Desktop alike, matches an imported invoice's customer by
// exact name and adds any name it lacks as a new customer, so "Example Robotics" on the quote and
// "Example Robotics, LLC" in the books makes a duplicate customer with one invoice on it. The name
// is typed once, on a quote's QuickBooks card or the quote log's batch card, and every later import
// file for that customer uses it.
//
// Rules:
// - Keyed by the quote's customer company with whitespace collapsed and case folded, so "ACME  Inc"
//   and "Acme Inc" are one customer; the books name is kept exactly as typed (spaces collapsed).
// - A name equal to the company, or blank, forgets the entry: the quote's company is used again.
// - Saved only after the file is built, so a refused download changes nothing.
// - D1 binds at most 100 parameters a statement: upserts go 16 rows (5 columns) a statement, all in
//   one batch.
// - Logs carry counts, never names.

import { collapseSpaces as collapse, customerKey } from "@shared/qbo-customer";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { AppContext } from "../context";
import { allInChunks, chunks } from "../db/in-chunks";
import { qboCustomerNames } from "../db/schema";

/** QuickBooks Desktop keeps 41 characters of a customer name; one limit for both editions. */
export const BOOKS_NAME_MAX = 41;

const ROWS_PER_STATEMENT = 16;

export { customerKey };

/** The remembered books names for these customer companies, keyed by `customerKey`. */
export async function booksNamesFor(
  ctx: AppContext,
  orgId: string,
  companies: readonly string[],
): Promise<Map<string, string>> {
  const keys = [...new Set(companies.map(customerKey))].filter((k) => k !== "");
  if (keys.length === 0) return new Map();
  const rows = await allInChunks(keys, (slice) =>
    ctx.db
      .select({ key: qboCustomerNames.customerKey, name: qboCustomerNames.booksName })
      .from(qboCustomerNames)
      .where(and(eq(qboCustomerNames.orgId, orgId), inArray(qboCustomerNames.customerKey, slice)))
      .all(),
  );
  return new Map(rows.map((r) => [r.key, r.name]));
}

export interface TypedBooksName {
  /** The quote's customer company. */
  company: string;
  /** The name in the books; blank or the company itself forgets the entry. */
  booksName: string;
}

/**
 * The name an invoice for `company` carries: what was typed for it in this request (blank meaning
 * the company), else the remembered name, else the company.
 */
export function resolveBooksName(
  company: string,
  typed: ReadonlyMap<string, string>,
  remembered: ReadonlyMap<string, string>,
): string {
  const key = customerKey(company);
  const t = typed.get(key);
  if (t !== undefined) return collapse(t) || company;
  return remembered.get(key) ?? company;
}

/** The typed names keyed by `customerKey` (a later entry for the same customer wins). */
export function typedByKey(entries: readonly TypedBooksName[]): Map<string, string> {
  return new Map(entries.map((e) => [customerKey(e.company), e.booksName]));
}

/** Saves the typed names: an upsert per name, a delete where it is blank or the company itself. */
export async function rememberBooksNames(
  ctx: AppContext,
  orgId: string,
  userId: string | null,
  entries: readonly TypedBooksName[],
): Promise<void> {
  const byKey = new Map<string, string>();
  for (const e of entries) {
    const key = customerKey(e.company);
    if (key) byKey.set(key, collapse(e.booksName));
  }
  if (byKey.size === 0) return;
  const forget: string[] = [];
  const keep: { key: string; name: string }[] = [];
  for (const [key, name] of byKey) {
    if (name === "" || name.toLowerCase() === key) forget.push(key);
    else keep.push({ key, name: name.slice(0, BOOKS_NAME_MAX) });
  }
  const updatedAt = ctx.now();
  const statements = [
    ...chunks(forget).map((slice) =>
      ctx.db
        .delete(qboCustomerNames)
        .where(
          and(eq(qboCustomerNames.orgId, orgId), inArray(qboCustomerNames.customerKey, slice)),
        ),
    ),
    ...chunks(keep, ROWS_PER_STATEMENT).map((slice) =>
      ctx.db
        .insert(qboCustomerNames)
        .values(
          slice.map((k) => ({
            orgId,
            customerKey: k.key,
            booksName: k.name,
            updatedBy: userId,
            updatedAt,
          })),
        )
        .onConflictDoUpdate({
          target: [qboCustomerNames.orgId, qboCustomerNames.customerKey],
          set: {
            booksName: sql`excluded.books_name`,
            updatedBy: sql`excluded.updated_by`,
            updatedAt: sql`excluded.updated_at`,
          },
        }),
    ),
  ];
  const [first, ...rest] = statements;
  if (first) await ctx.db.batch([first, ...rest]);
  ctx.logger.info("quickbooks.customer_names_saved", {
    orgId,
    saved: keep.length,
    forgotten: forget.length,
  });
}
