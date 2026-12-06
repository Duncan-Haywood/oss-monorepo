// A customer's saved payment terms (shared/customer-terms.ts for the rules), set on the Customers page
// under PUT /customers/terms and read by the QuickBooks invoice cards (services/quickbooks.ts and
// quickbooks-batch.ts), which take their due days and Desktop terms name from them.
//
// - Scoped by orgId; saved only under a company this shop has a quote for (the caller checks).
// - Blank forgets the entry.
// - A spelling merged into another customer (`customer_merges`) reads that customer's terms.
// - Logs carry the org, never the customer or the terms.
import { type CustomerTermsDto, parseCustomerTerms, TermsError } from "@shared/customer-terms";
import { customerKey } from "@shared/qbo-customer";
import { termsDueDays } from "@shared/qbo-invoice";
import { and, eq, inArray } from "drizzle-orm";
import type { AppContext } from "../context";
import { allInChunks } from "../db/in-chunks";
import { customerMerges, customerTerms } from "../db/schema";
import { badRequest } from "../lib/errors";
import { mergedKey } from "./customer-addresses";

/** Saved terms by customer key, for these companies (every saved row when none are named). */
export async function termsFor(
  ctx: AppContext,
  orgId: string,
  companies?: readonly string[],
): Promise<Map<string, string>> {
  const keys = companies ? [...new Set(companies.map(customerKey).filter(Boolean))] : null;
  if (keys && keys.length === 0) return new Map();
  const cols = { customerKey: customerTerms.customerKey, terms: customerTerms.terms };
  if (!keys) {
    const rows = await ctx.db
      .select(cols)
      .from(customerTerms)
      .where(eq(customerTerms.orgId, orgId))
      .all();
    return new Map(rows.map((r) => [r.customerKey, r.terms]));
  }
  // A spelling merged into another customer takes that customer's terms, falling back to any saved
  // under its own spelling before the merge (as customer-addresses.ts does for addresses).
  const merges = await allInChunks(keys, (slice) =>
    ctx.db
      .select({ fromKey: customerMerges.fromKey, intoKey: customerMerges.intoKey })
      .from(customerMerges)
      .where(and(eq(customerMerges.orgId, orgId), inArray(customerMerges.fromKey, slice)))
      .all(),
  );
  const into = new Map(merges.map((m) => [m.fromKey, m.intoKey]));
  const lookup = [...new Set([...keys, ...into.values()])];
  const rows = await allInChunks(lookup, (slice) =>
    ctx.db
      .select(cols)
      .from(customerTerms)
      .where(and(eq(customerTerms.orgId, orgId), inArray(customerTerms.customerKey, slice)))
      .all(),
  );
  const saved = new Map(rows.map((r) => [r.customerKey, r.terms]));
  const out = new Map<string, string>();
  for (const key of keys) {
    const merged = into.get(key);
    const terms = (merged ? saved.get(merged) : undefined) ?? saved.get(key);
    if (terms) out.set(key, terms);
  }
  return out;
}

/** The saved terms for one company, or null. */
export async function savedTermsFor(
  ctx: AppContext,
  orgId: string,
  company: string,
): Promise<string | null> {
  return (await termsFor(ctx, orgId, [company])).get(customerKey(company)) ?? null;
}

/** Save (or, blank, forget) the terms for `company`; the caller checks the shop quoted it. */
export async function saveCustomerTerms(
  ctx: AppContext,
  orgId: string,
  company: string,
  userId: string | null,
  text: string,
): Promise<CustomerTermsDto> {
  const own = customerKey(company);
  if (!own) throw badRequest("Name the customer");
  // Saved under the customer this spelling was merged into, so every spelling of it shares them.
  const key = await mergedKey(ctx, orgId, own);
  let terms: string;
  try {
    terms = parseCustomerTerms(text);
  } catch (e) {
    if (e instanceof TermsError) throw badRequest(e.message);
    throw e;
  }
  const where = and(eq(customerTerms.orgId, orgId), eq(customerTerms.customerKey, key));
  if (terms === "") {
    await ctx.db.delete(customerTerms).where(where);
    ctx.logger.info("customer_terms.forgotten", { orgId });
    return { company, terms: null, dueDays: null, updatedAt: null };
  }
  const updatedAt = ctx.now();
  const values = { terms, updatedBy: userId, updatedAt };
  await ctx.db
    .insert(customerTerms)
    .values({ orgId, customerKey: key, ...values })
    .onConflictDoUpdate({ target: [customerTerms.orgId, customerTerms.customerKey], set: values });
  ctx.logger.info("customer_terms.saved", { orgId });
  return { company, terms, dueDays: termsDueDays(terms), updatedAt: updatedAt.toISOString() };
}
