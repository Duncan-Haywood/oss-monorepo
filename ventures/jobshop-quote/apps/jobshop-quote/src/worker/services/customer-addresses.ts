// A customer's saved bill-to and ship-to address (shared/customer-address.ts for the rules). Typed
// once on any quote to that customer, under GET/PUT /quotes/:quoteId/customer-address; the quote PDF
// prints the bill-to under "Prepared for" and the packing slip ships to the ship-to (else the
// bill-to) when no address is typed on the slip itself.
//
// - Scoped by orgId; the customer is the quote's company, so a quote id from another shop is a 404.
// - Both fields blank forgets the entry.
// - The customer list (GET /customers, PUT /customers/address) edits the same rows by name.
// - Logs carry the org and counts, never the address.
import { AddressError, type CustomerAddressDto, parseAddressLines } from "@shared/customer-address";
import { type CustomerListDto, customerRows } from "@shared/customers";
import { collapseSpaces, customerKey } from "@shared/qbo-customer";
import { and, eq } from "drizzle-orm";
import type { AppContext } from "../context";
import { customerAddresses, quotes } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";

const split = (text: string) => (text === "" ? [] : text.split("\n"));

/** The saved address for `company`; empty lines when none is saved. */
export async function addressFor(
  ctx: AppContext,
  orgId: string,
  company: string,
): Promise<CustomerAddressDto> {
  const key = customerKey(company);
  const row = key
    ? await ctx.db
        .select()
        .from(customerAddresses)
        .where(and(eq(customerAddresses.orgId, orgId), eq(customerAddresses.customerKey, key)))
        .get()
    : undefined;
  return {
    company,
    billTo: row ? split(row.billTo) : [],
    shipTo: row ? split(row.shipTo) : [],
    updatedAt: row ? row.updatedAt.toISOString() : null,
  };
}

async function quoteCompany(ctx: AppContext, orgId: string, quoteId: string): Promise<string> {
  const row = await ctx.db
    .select({ company: quotes.customerCompany })
    .from(quotes)
    .where(and(eq(quotes.id, quoteId), eq(quotes.orgId, orgId)))
    .get();
  if (!row) throw notFound("Quote");
  return row.company;
}

/** The address saved for this quote's customer. */
export async function quoteCustomerAddress(ctx: AppContext, orgId: string, quoteId: string) {
  return addressFor(ctx, orgId, await quoteCompany(ctx, orgId, quoteId));
}

/** Save (or, both blank, forget) the address for this quote's customer. */
export async function saveQuoteCustomerAddress(
  ctx: AppContext,
  orgId: string,
  quoteId: string,
  userId: string | null,
  input: { billTo: string; shipTo: string },
): Promise<CustomerAddressDto> {
  return saveAddress(ctx, orgId, await quoteCompany(ctx, orgId, quoteId), userId, input);
}

/**
 * Save (or forget) the address of a customer named on the customer list. The name must be one the
 * shop has quoted or already saved an address for, so the list cannot grow customers by typo.
 */
export async function saveNamedCustomerAddress(
  ctx: AppContext,
  orgId: string,
  userId: string | null,
  input: { company: string; billTo: string; shipTo: string },
): Promise<CustomerAddressDto> {
  const key = customerKey(input.company);
  if (!key) throw badRequest("Name the customer");
  if (!(await isKnownCustomer(ctx, orgId, key))) throw notFound("Customer");
  return saveAddress(ctx, orgId, collapseSpaces(input.company), userId, input);
}

async function isKnownCustomer(ctx: AppContext, orgId: string, key: string): Promise<boolean> {
  const saved = await ctx.db
    .select({ k: customerAddresses.customerKey })
    .from(customerAddresses)
    .where(and(eq(customerAddresses.orgId, orgId), eq(customerAddresses.customerKey, key)))
    .get();
  if (saved) return true;
  // Quote names are stored as typed, so the key is compared after the same folding in JS.
  const names = await ctx.db
    .selectDistinct({ company: quotes.customerCompany })
    .from(quotes)
    .where(eq(quotes.orgId, orgId))
    .all();
  return names.some((n) => customerKey(n.company) === key);
}

/** Every customer the shop has quoted, with its saved address (shared/customers.ts). */
export async function listCustomers(ctx: AppContext, orgId: string): Promise<CustomerListDto> {
  const [quoteRows, saved] = await Promise.all([
    ctx.db
      .select({
        id: quotes.id,
        quoteNumber: quotes.quoteNumber,
        status: quotes.status,
        customerCompany: quotes.customerCompany,
        createdAt: quotes.createdAt,
      })
      .from(quotes)
      .where(eq(quotes.orgId, orgId))
      .all(),
    ctx.db.select().from(customerAddresses).where(eq(customerAddresses.orgId, orgId)).all(),
  ]);
  return customerRows(
    quoteRows,
    saved.map((a) => ({
      customerKey: a.customerKey,
      billTo: split(a.billTo),
      shipTo: split(a.shipTo),
      updatedAt: a.updatedAt,
    })),
  );
}

async function saveAddress(
  ctx: AppContext,
  orgId: string,
  company: string,
  userId: string | null,
  input: { billTo: string; shipTo: string },
): Promise<CustomerAddressDto> {
  const key = customerKey(company);
  if (!key) throw badRequest("Name the customer on the quote first");
  let billTo: string[];
  let shipTo: string[];
  try {
    billTo = parseAddressLines(input.billTo, "bill-to");
    shipTo = parseAddressLines(input.shipTo, "ship-to");
  } catch (e) {
    if (e instanceof AddressError) throw badRequest(e.message);
    throw e;
  }
  const where = and(eq(customerAddresses.orgId, orgId), eq(customerAddresses.customerKey, key));
  if (billTo.length === 0 && shipTo.length === 0) {
    await ctx.db.delete(customerAddresses).where(where);
    ctx.logger.info("customer_address.forgotten", { orgId });
    return { company, billTo, shipTo, updatedAt: null };
  }
  const updatedAt = ctx.now();
  const values = {
    billTo: billTo.join("\n"),
    shipTo: shipTo.join("\n"),
    updatedBy: userId,
    updatedAt,
  };
  await ctx.db
    .insert(customerAddresses)
    .values({ orgId, customerKey: key, ...values })
    .onConflictDoUpdate({
      target: [customerAddresses.orgId, customerAddresses.customerKey],
      set: values,
    });
  ctx.logger.info("customer_address.saved", {
    orgId,
    billToLines: billTo.length,
    shipToLines: shipTo.length,
  });
  return { company, billTo, shipTo, updatedAt: updatedAt.toISOString() };
}
