// Customers: every company the shop has quoted, with its quote counts, win rate, open and won value,
// newest contact and saved bill-to/ship-to (shared/customers.ts does the grouping), and the saved
// address and payment terms edited from that list without opening a quote.
//
// - Every query is scoped by orgId: one shop never sees another's customers.
// - An address or payment terms are saved only under a company this shop has a quote for (404
//   otherwise), so the list endpoint cannot be used to store arbitrary rows.
// - A merge folds one spelling into another customer (shared/customers.ts); both must be companies
//   this shop has quoted, it never rewrites a quote, and deleting it undoes it.
// - Logs carry the org and counts, never names or addresses.
import { readShipTos } from "@shared/customer-address";
import { type CustomersDto, customerList, resolveMerges } from "@shared/customers";
import { customerKey } from "@shared/qbo-customer";
import { csvField } from "@shared/rate-card-import";
import { and, desc, eq } from "drizzle-orm";
import type { AppContext } from "../context";
import { customerAddresses, customerMerges, quotes } from "../db/schema";
import { badRequest, conflict, notFound } from "../lib/errors";
import { saveCustomerAddress } from "./customer-addresses";
import { saveCustomerTerms, termsFor } from "./customer-terms";

/** Newest quotes read for the list; older ones are left out and the page says so. */
export const MAX_CUSTOMER_QUOTES = 5_000;

/** Merges a shop may keep; past this the shop is asked to undo some first. */
export const MAX_CUSTOMER_MERGES = 1_000;

const mergesOf = (ctx: AppContext, orgId: string) =>
  ctx.db
    .select({ fromKey: customerMerges.fromKey, intoKey: customerMerges.intoKey })
    .from(customerMerges)
    .where(eq(customerMerges.orgId, orgId))
    .all();

const split = (text: string) => (text === "" ? [] : text.split("\n"));

export async function listCustomers(ctx: AppContext, orgId: string): Promise<CustomersDto> {
  const rows = await ctx.db
    .select({
      id: quotes.id,
      quoteNumber: quotes.quoteNumber,
      revNumber: quotes.revNumber,
      status: quotes.status,
      customerCompany: quotes.customerCompany,
      customerContact: quotes.customerContact,
      customerEmail: quotes.customerEmail,
      createdAt: quotes.createdAt,
      headlineTotalCents: quotes.headlineTotalCents,
      wonAmountCents: quotes.wonAmountCents,
    })
    .from(quotes)
    .where(eq(quotes.orgId, orgId))
    .orderBy(desc(quotes.createdAt), desc(quotes.quoteNumber))
    .limit(MAX_CUSTOMER_QUOTES + 1)
    .all();
  const truncated = rows.length > MAX_CUSTOMER_QUOTES;
  const addresses = await ctx.db
    .select({
      customerKey: customerAddresses.customerKey,
      billTo: customerAddresses.billTo,
      shipTo: customerAddresses.shipTo,
    })
    .from(customerAddresses)
    .where(eq(customerAddresses.orgId, orgId))
    .all();
  const merges = await mergesOf(ctx, orgId);
  const customers = customerList(
    rows.slice(0, MAX_CUSTOMER_QUOTES).map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
    addresses.map((a) => ({
      customerKey: a.customerKey,
      billTo: split(a.billTo),
      shipTos: readShipTos(a.shipTo),
    })),
    merges,
  );
  const saved = await termsFor(ctx, orgId);
  const paymentTerms: Record<string, string> = {};
  for (const c of customers) {
    const t = saved.get(c.key);
    if (t) paymentTerms[c.key] = t;
  }
  return { customers, truncated, paymentTerms };
}

/** The spelling keys of every company this shop has quoted. */
async function quotedKeys(ctx: AppContext, orgId: string): Promise<Set<string>> {
  const spellings = await ctx.db
    .select({ company: quotes.customerCompany })
    .from(quotes)
    .where(eq(quotes.orgId, orgId))
    .groupBy(quotes.customerCompany)
    .all();
  return new Set(spellings.map((r) => customerKey(r.company)).filter(Boolean));
}

/**
 * Merge the customer spelled `from` into `into`: its quotes count under `into` on the Customers page
 * and its quote cards read `into`'s saved address. A customer already merged elsewhere moves; one
 * that others were merged into takes them along.
 */
export async function mergeCustomers(
  ctx: AppContext,
  orgId: string,
  userId: string | null,
  input: { from: string; into: string },
): Promise<CustomersDto> {
  const fromKey = customerKey(input.from);
  const intoKey = customerKey(input.into);
  if (!fromKey || !intoKey) throw badRequest("Name both customers");
  if (fromKey === intoKey) throw badRequest("Pick a different customer to merge into");
  const keys = await quotedKeys(ctx, orgId);
  if (!keys.has(fromKey) || !keys.has(intoKey)) throw notFound("Customer");
  const merges = await mergesOf(ctx, orgId);
  const final = resolveMerges(merges).get(intoKey) ?? intoKey;
  if (final === fromKey)
    throw conflict(
      `${input.into.trim()} is already merged into ${input.from.trim()}; undo that first`,
    );
  const existing = merges.some((m) => m.fromKey === fromKey);
  if (!existing && merges.length >= MAX_CUSTOMER_MERGES)
    throw conflict(`A shop keeps at most ${MAX_CUSTOMER_MERGES} merges; undo some first`);
  const mergedAt = ctx.now();
  await ctx.db.batch([
    ctx.db
      .insert(customerMerges)
      .values({ orgId, fromKey, intoKey: final, mergedBy: userId, mergedAt })
      .onConflictDoUpdate({
        target: [customerMerges.orgId, customerMerges.fromKey],
        set: { intoKey: final, mergedBy: userId, mergedAt },
      }),
    // Spellings already merged into `from` follow it, so every row points at a final customer.
    ctx.db
      .update(customerMerges)
      .set({ intoKey: final })
      .where(and(eq(customerMerges.orgId, orgId), eq(customerMerges.intoKey, fromKey))),
  ]);
  ctx.logger.info("customer.merged", { orgId, moved: existing });
  return listCustomers(ctx, orgId);
}

/** Undo the merge of the spelling `from`: its quotes count under their own name again. */
export async function unmergeCustomer(
  ctx: AppContext,
  orgId: string,
  input: { from: string },
): Promise<CustomersDto> {
  const fromKey = customerKey(input.from);
  if (!fromKey) throw badRequest("Name the customer");
  const gone = await ctx.db
    .delete(customerMerges)
    .where(and(eq(customerMerges.orgId, orgId), eq(customerMerges.fromKey, fromKey)))
    .returning({ fromKey: customerMerges.fromKey });
  if (gone.length === 0) throw notFound("Merge");
  ctx.logger.info("customer.unmerged", { orgId });
  return listCustomers(ctx, orgId);
}

/** The company as one of this shop's quotes spells it; 404 for a customer it never quoted. */
async function quotedCompany(ctx: AppContext, orgId: string, name: string): Promise<string> {
  const key = customerKey(name);
  if (!key) throw badRequest("Name the customer");
  // Compared as customerKey does (spaces collapsed, case folded); one row per spelling.
  const spellings = await ctx.db
    .select({ company: quotes.customerCompany })
    .from(quotes)
    .where(eq(quotes.orgId, orgId))
    .groupBy(quotes.customerCompany)
    .all();
  const company = spellings.find((r) => customerKey(r.company) === key)?.company;
  if (!company) throw notFound("Customer");
  return company;
}

/** Save the address of a customer this shop has quoted, named as any of its quotes spells it. */
export async function saveListedCustomerAddress(
  ctx: AppContext,
  orgId: string,
  userId: string | null,
  input: { company: string; billTo: string; shipTo: string },
) {
  const company = await quotedCompany(ctx, orgId, input.company);
  return saveCustomerAddress(ctx, orgId, company, userId, input);
}

/** Save (blank: forget) the payment terms of a customer this shop has quoted. */
export async function saveListedCustomerTerms(
  ctx: AppContext,
  orgId: string,
  userId: string | null,
  input: { company: string; terms: string },
) {
  const company = await quotedCompany(ctx, orgId, input.company);
  return saveCustomerTerms(ctx, orgId, company, userId, input.terms);
}

const CSV_HEADER = [
  "Customer",
  "Contact",
  "Email",
  "Quotes",
  "Drafts",
  "Open",
  "Won",
  "Lost",
  "Expired",
  "Win rate %",
  "Open value",
  "Won value",
  "First quote",
  "Last quote",
  "Bill to",
  "Ship to",
  "Payment terms",
  "Merged from",
];

const amount = (cents: number) => (cents / 100).toFixed(2);

/** The list as CSV for a spreadsheet or CRM import; address lines joined with ", ", ship-tos with "; ". */
export function customersCsv(dto: CustomersDto): string {
  const rows = dto.customers.map((c) =>
    [
      c.company,
      c.contact ?? "",
      c.email ?? "",
      String(c.quotes),
      String(c.drafts),
      String(c.open),
      String(c.won),
      String(c.lost),
      String(c.expired),
      c.winRate === null ? "" : String(Math.round(c.winRate * 100)),
      amount(c.openCents),
      amount(c.wonCents),
      c.firstQuoteAt.slice(0, 10),
      c.lastQuoteAt.slice(0, 10),
      c.billTo.join(", "),
      c.shipTos.map((lines) => lines.join(", ")).join("; "),
      dto.paymentTerms[c.key] ?? "",
      c.mergedFrom.join("; "),
    ]
      .map(csvField)
      .join(","),
  );
  return `${[CSV_HEADER.join(","), ...rows].join("\r\n")}\r\n`;
}
