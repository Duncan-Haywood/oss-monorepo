// A customer's saved bill-to and ship-to address (shared/customer-address.ts for the rules). Typed
// once on any quote to that customer, under GET/PUT /quotes/:quoteId/customer-address; the quote PDF
// prints the bill-to under "Prepared for" and the packing slip ships to the ship-to (else the
// bill-to) when no address is typed on the slip itself.
//
// - Scoped by orgId; the customer is the quote's company, so a quote id from another shop is a 404.
// - Both fields blank forgets the entry. Several ship-to addresses: a blank line between them.
// - A spelling merged into another customer (`customer_merges`) reads and saves that customer's
//   address, falling back to one saved under its own spelling before the merge.
// - Logs carry the org and counts, never the address.
import {
  AddressError,
  type CustomerAddressDto,
  formatShipTos,
  parseAddressLines,
  parseShipTos,
  readShipTos,
} from "@shared/customer-address";
import { customerKey } from "@shared/qbo-customer";
import { and, eq, inArray } from "drizzle-orm";
import type { AppContext } from "../context";
import { allInChunks } from "../db/in-chunks";
import { customerAddresses, customerMerges, quotes } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";

const split = (text: string) => (text === "" ? [] : text.split("\n"));

/** The customer `key` was merged into, else `key` itself. */
export async function mergedKey(ctx: AppContext, orgId: string, key: string): Promise<string> {
  const row = await ctx.db
    .select({ intoKey: customerMerges.intoKey })
    .from(customerMerges)
    .where(and(eq(customerMerges.orgId, orgId), eq(customerMerges.fromKey, key)))
    .get();
  return row?.intoKey ?? key;
}

const addressRow = (ctx: AppContext, orgId: string, key: string) =>
  ctx.db
    .select()
    .from(customerAddresses)
    .where(and(eq(customerAddresses.orgId, orgId), eq(customerAddresses.customerKey, key)))
    .get();

/** The saved address for `company`; empty lines when none is saved. */
export async function addressFor(
  ctx: AppContext,
  orgId: string,
  company: string,
): Promise<CustomerAddressDto> {
  const own = customerKey(company);
  const key = own ? await mergedKey(ctx, orgId, own) : "";
  const row = key
    ? ((await addressRow(ctx, orgId, key)) ??
      (key !== own ? await addressRow(ctx, orgId, own) : undefined))
    : undefined;
  const shipTos = row ? readShipTos(row.shipTo) : [];
  return {
    company,
    billTo: row ? split(row.billTo) : [],
    shipTo: shipTos[0] ?? [],
    shipTos,
    updatedAt: row ? row.updatedAt.toISOString() : null,
  };
}

/**
 * The saved bill-to lines of several customers at once (the batch invoice files), by `customerKey`;
 * a customer with none saved is absent.
 */
export async function billToByCustomer(
  ctx: AppContext,
  orgId: string,
  companies: readonly string[],
): Promise<Map<string, string[]>> {
  const keys = [...new Set(companies.map(customerKey).filter(Boolean))];
  const rows = await allInChunks(keys, (slice) =>
    ctx.db
      .select({ key: customerAddresses.customerKey, billTo: customerAddresses.billTo })
      .from(customerAddresses)
      .where(and(eq(customerAddresses.orgId, orgId), inArray(customerAddresses.customerKey, slice)))
      .all(),
  );
  return new Map(rows.filter((r) => r.billTo !== "").map((r) => [r.key, split(r.billTo)]));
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
  return saveCustomerAddress(ctx, orgId, await quoteCompany(ctx, orgId, quoteId), userId, input);
}

/** Save (or, both blank, forget) the address for `company`; the caller checks the shop quoted it. */
export async function saveCustomerAddress(
  ctx: AppContext,
  orgId: string,
  company: string,
  userId: string | null,
  input: { billTo: string; shipTo: string },
): Promise<CustomerAddressDto> {
  const own = customerKey(company);
  if (!own) throw badRequest("Name the customer on the quote first");
  const key = await mergedKey(ctx, orgId, own);
  let billTo: string[];
  let shipTos: string[][];
  try {
    billTo = parseAddressLines(input.billTo, "bill-to");
    shipTos = parseShipTos(input.shipTo);
  } catch (e) {
    if (e instanceof AddressError) throw badRequest(e.message);
    throw e;
  }
  const where = and(eq(customerAddresses.orgId, orgId), eq(customerAddresses.customerKey, key));
  const shipTo = shipTos[0] ?? [];
  if (billTo.length === 0 && shipTos.length === 0) {
    await ctx.db.delete(customerAddresses).where(where);
    ctx.logger.info("customer_address.forgotten", { orgId });
    return { company, billTo, shipTo, shipTos, updatedAt: null };
  }
  const updatedAt = ctx.now();
  const values = {
    billTo: billTo.join("\n"),
    shipTo: formatShipTos(shipTos),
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
    shipTos: shipTos.length,
  });
  return { company, billTo, shipTo, shipTos, updatedAt: updatedAt.toISOString() };
}
