// Several won quotes in one QuickBooks import file (docs/QUICKBOOKS.md, "Several won quotes in one
// file"): the bookkeeper who invoices weekly downloads one Online CSV or one Desktop IIF instead of
// one per quote. Each invoice is planned exactly as the single-quote file plans it
// (`planQuoteInvoice` with no picks: the quantities the customer accepted online, else each line's
// only break), so a quote whose lines were quoted at several quantities with no acceptance is listed
// as needing its quantities picked on the quote, never guessed.
//
// Rules:
// - Won quotes only, at most 100 a file (QuickBooks Online's own limit, kept for Desktop too).
// - Quotes from the sample RFQ are never in a file: their customer is invented.
// - A quote already sent through the connection is flagged in the list (importing it too would
//   bill it twice) and refused in a file. Each download records which quotes it carried
//   (services/quickbooks-exports.ts); the list shows that and the card leaves them unticked, but a
//   quote that went into a file is never refused (a download is not proof of an import).
// - D1 allows 50 queries a request on the free plan, so the list reads quotes, lines, acceptances
//   and sent invoices in a fixed handful of statements, not one per quote.
// - Each invoice's customer is the name the shop's QuickBooks uses for it
//   (services/quickbooks-customers.ts): typed on the card in this request, else remembered from an
//   earlier file, else the quote's company. Typed names are remembered once the file is built.
// - A customer with payment terms saved on the Customers page (services/customer-terms.ts) gets
//   them on every invoice: their due days when they name any ("Net 45"), and in the Desktop file
//   their name as the TERMS. The card's due days and terms apply to the other customers.
// - Logs carry ids and counts, never customer names or amounts.

import type { InvoiceBatchDto, InvoiceBatchItemDto } from "@shared/api";
import { invoiceBillTo } from "@shared/customer-address";
import { invoiceTerms } from "@shared/customer-terms";
import { iifField, invoicesIif, QBD_DEFAULTS, QBD_LIMITS, toWindows1252 } from "@shared/qbd-iif";
import {
  dueDaysFromTerms,
  type InvoiceCsvInput,
  invoiceMemo,
  invoicesImportCsv,
  planQuoteInvoice,
  QBO_IMPORT_MAX_INVOICES,
  QBO_IMPORT_MAX_ROWS,
  qboDocNumber,
} from "@shared/qbo-invoice";
import { quoteLabel } from "@shared/quote-label";
import { shopDay } from "@shared/time-zone";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import type { AppContext } from "../context";
import { allInChunks } from "../db/in-chunks";
import { qboQuoteInvoices, quoteLines, quoteResponses, quotes, rfqs } from "../db/schema";
import { badRequest } from "../lib/errors";
import { billToByCustomer } from "./customer-addresses";
import { termsFor } from "./customer-terms";
import { onlineImportItemName } from "./quickbooks";
import {
  booksNamesFor,
  customerKey,
  rememberBooksNames,
  resolveBooksName,
  type TypedBooksName,
  typedByKey,
} from "./quickbooks-customers";
import { fileExportsFor, recordFileExports } from "./quickbooks-exports";
import { getSettings } from "./ratecard";

/** How many recently won quotes the list offers (newest win first). */
export const BATCH_LIST_LIMIT = 200;

interface Planned {
  item: InvoiceBatchItemDto;
  quote: { quoteNumber: number; revNumber: number; poNumber: string | null; customer: string };
  lines: InvoiceCsvInput["lines"];
}

/** Won quotes (all of them, or the ids given), each planned for an invoice. */
async function planWon(ctx: AppContext, orgId: string, ids?: readonly string[]) {
  const rows = ids
    ? await allInChunks(ids, (slice) =>
        ctx.db
          .select({ q: quotes, isSample: rfqs.isSample })
          .from(quotes)
          .leftJoin(rfqs, eq(rfqs.id, quotes.rfqId))
          .where(and(eq(quotes.orgId, orgId), inArray(quotes.id, slice)))
          .all(),
      )
    : await ctx.db
        .select({ q: quotes, isSample: rfqs.isSample })
        .from(quotes)
        .leftJoin(rfqs, eq(rfqs.id, quotes.rfqId))
        .where(and(eq(quotes.orgId, orgId), eq(quotes.status, "won")))
        .orderBy(desc(quotes.decidedAt), desc(quotes.quoteNumber))
        .limit(BATCH_LIST_LIMIT)
        .all();
  const quoteIds = rows.map((r) => r.q.id);
  const [lines, responses, sent, files, booksNames, savedTerms] = await Promise.all([
    allInChunks(quoteIds, (slice) =>
      ctx.db
        .select()
        .from(quoteLines)
        .where(and(eq(quoteLines.orgId, orgId), inArray(quoteLines.quoteId, slice)))
        .orderBy(asc(quoteLines.position), asc(quoteLines.createdAt))
        .all(),
    ),
    allInChunks(quoteIds, (slice) =>
      ctx.db
        .select({
          quoteId: quoteResponses.quoteId,
          decision: quoteResponses.decision,
          choices: quoteResponses.choices,
        })
        .from(quoteResponses)
        .where(and(eq(quoteResponses.orgId, orgId), inArray(quoteResponses.quoteId, slice)))
        .all(),
    ),
    allInChunks(quoteIds, (slice) =>
      ctx.db
        .select({ quoteId: qboQuoteInvoices.quoteId, docNumber: qboQuoteInvoices.docNumber })
        .from(qboQuoteInvoices)
        .where(and(eq(qboQuoteInvoices.orgId, orgId), inArray(qboQuoteInvoices.quoteId, slice)))
        .all(),
    ),
    fileExportsFor(ctx, orgId, quoteIds),
    booksNamesFor(
      ctx,
      orgId,
      rows.map((r) => r.q.customerCompany),
    ),
    termsFor(
      ctx,
      orgId,
      rows.map((r) => r.q.customerCompany),
    ),
  ]);
  const linesBy = new Map<string, (typeof lines)[number][]>();
  for (const l of lines) linesBy.set(l.quoteId, [...(linesBy.get(l.quoteId) ?? []), l]);
  const acceptedBy = new Map(
    responses
      .filter((r) => r.decision === "accepted")
      .map((r) => [r.quoteId, r.choices.map((c) => ({ lineId: c.lineId, quantity: c.quantity }))]),
  );
  const sentBy = new Map(sent.map((s) => [s.quoteId, s.docNumber]));

  return rows.map(({ q, isSample }): Planned => {
    const plan = planQuoteInvoice(linesBy.get(q.id) ?? [], [], acceptedBy.get(q.id) ?? null);
    const inQuickBooks = sentBy.get(q.id) ?? null;
    const problem =
      q.status !== "won"
        ? "not won"
        : isSample
          ? "from the sample RFQ, whose customer is invented"
          : inQuickBooks
            ? `already sent to QuickBooks as invoice ${inQuickBooks}`
            : plan.ok
              ? null
              : plan.error;
    return {
      item: {
        quoteId: q.id,
        label: quoteLabel(q.quoteNumber, q.revNumber),
        docNumber: qboDocNumber(q.quoteNumber, q.revNumber),
        customerCompany: q.customerCompany,
        booksCustomer: booksNames.get(customerKey(q.customerCompany)) ?? null,
        paymentTerms: savedTerms.get(customerKey(q.customerCompany)) ?? null,
        poNumber: q.poNumber,
        decidedAt: q.decidedAt?.toISOString() ?? null,
        totalCents: plan.ok ? plan.totalCents : null,
        lineCount: plan.ok ? plan.lines.length : 0,
        inQuickBooks,
        inFile: files.get(q.id) ?? null,
        problem,
      },
      quote: {
        quoteNumber: q.quoteNumber,
        revNumber: q.revNumber,
        poNumber: q.poNumber,
        customer: q.customerCompany,
      },
      lines: plan.ok ? plan.lines : [],
    };
  });
}

/** GET /quotes/invoice-batch: recently won quotes, each ready for a file or with the reason not. */
export async function invoiceBatchList(ctx: AppContext, orgId: string): Promise<InvoiceBatchDto> {
  const [planned, settings] = await Promise.all([planWon(ctx, orgId), getSettings(ctx, orgId)]);
  return {
    items: planned.map((p) => p.item),
    defaultDueDays: dueDaysFromTerms(settings.quoteTerms),
    maxInvoices: QBO_IMPORT_MAX_INVOICES,
    maxRows: QBO_IMPORT_MAX_ROWS,
  };
}

/** The chosen quotes, in the order given, all ready; otherwise a 400 naming each that is not. */
async function readyQuotes(ctx: AppContext, orgId: string, quoteIds: readonly string[]) {
  if (new Set(quoteIds).size !== quoteIds.length) throw badRequest("A quote is chosen twice");
  const planned = await planWon(ctx, orgId, quoteIds);
  const byId = new Map(planned.map((p) => [p.item.quoteId, p]));
  const problems: string[] = [];
  const out: Planned[] = [];
  for (const id of quoteIds) {
    const p = byId.get(id);
    // Another shop's quote, or one deleted since the list loaded: named by position, never by id.
    if (!p) problems.push("a chosen quote is not in this shop");
    else if (p.item.problem) problems.push(`${p.item.label}: ${p.item.problem}`);
    else out.push(p);
  }
  if (problems.length > 0) {
    throw badRequest(`Not in the file until fixed on the quote: ${problems.join("; ")}`, {
      quotes: problems,
    });
  }
  const rows = out.reduce((n, p) => n + p.lines.length, 0);
  if (rows > QBO_IMPORT_MAX_ROWS) {
    throw badRequest(
      `These invoices have ${rows} lines; QuickBooks imports at most ${QBO_IMPORT_MAX_ROWS} a file. Choose fewer quotes.`,
    );
  }
  return out;
}

type BatchNames = { customerNames?: { customer: string; name: string }[] | undefined };

/** The typed names for customers in the file, and each chosen quote's customer as the books name it. */
function namesFor(chosen: readonly Planned[], body: BatchNames) {
  const inFile = new Set(chosen.map((p) => customerKey(p.quote.customer)));
  // Only names for customers in this file are used or saved.
  const typedList: TypedBooksName[] = (body.customerNames ?? [])
    .filter((n) => inFile.has(customerKey(n.customer)))
    .map((n) => ({ company: n.customer, booksName: n.name }));
  const typed = typedByKey(typedList);
  const remembered = new Map(
    chosen.flatMap((p) =>
      p.item.booksCustomer ? [[customerKey(p.quote.customer), p.item.booksCustomer] as const] : [],
    ),
  );
  const customerOf = (p: Planned) => resolveBooksName(p.quote.customer, typed, remembered);
  return { typedList, customerOf };
}

/** What a file records for each quote it carries. */
const exported = (p: Planned) => ({
  quoteId: p.item.quoteId,
  docNumber: p.item.docNumber,
  totalCents: p.item.totalCents ?? 0,
});

/** POST /quotes/quickbooks-batch.csv: one QuickBooks Online import file for the chosen won quotes. */
export async function invoiceBatchCsv(
  ctx: AppContext,
  orgId: string,
  body: { quoteIds: string[]; dueDays: number } & BatchNames,
  userId: string | null = null,
): Promise<{ csv: string; count: number }> {
  const [chosen, settings, itemName] = await Promise.all([
    readyQuotes(ctx, orgId, body.quoteIds),
    getSettings(ctx, orgId),
    onlineImportItemName(ctx, orgId),
  ]);
  const invoiceDay = shopDay(ctx.now(), settings.timeZone);
  const { typedList, customerOf } = namesFor(chosen, body);
  const csv = invoicesImportCsv(
    chosen.map((p) => ({
      docNumber: p.item.docNumber,
      customer: customerOf(p),
      invoiceDay,
      dueDays: invoiceTerms(p.item.paymentTerms, body.dueDays).dueDays,
      memo: invoiceMemo(p.quote),
      itemName,
      lines: p.lines,
    })),
  );
  ctx.logger.info("quickbooks.invoice_batch_csv", { orgId, invoices: chosen.length });
  await recordFileExports(ctx, orgId, userId, "csv", "batch", chosen.map(exported));
  await rememberBooksNames(ctx, orgId, userId, typedList);
  return { csv, count: chosen.length };
}

/** POST /quotes/quickbooks-batch.iif: one QuickBooks Desktop IIF file for the chosen won quotes. */
export async function invoiceBatchIif(
  ctx: AppContext,
  orgId: string,
  body: {
    quoteIds: string[];
    dueDays: number;
    itemName?: string | undefined;
    incomeAccount?: string | undefined;
    terms?: string | undefined;
  } & BatchNames,
  userId: string | null = null,
): Promise<{ bytes: Uint8Array<ArrayBuffer>; count: number }> {
  const [chosen, settings] = await Promise.all([
    readyQuotes(ctx, orgId, body.quoteIds),
    getSettings(ctx, orgId),
  ]);
  const billTo = await billToByCustomer(
    ctx,
    orgId,
    chosen.map((p) => p.quote.customer),
  );
  // Desktop keeps 41 characters of a customer name and would add a longer one as a new customer:
  // name each quote over it, so the estimator types the books' name for that customer on the card.
  const { typedList, customerOf } = namesFor(chosen, body);
  const long = chosen.filter(
    (p) => iifField(customerOf(p).replace(/\s+/g, " ")).length > QBD_LIMITS.customer,
  );
  if (long.length > 0) {
    throw badRequest(
      `QuickBooks Desktop takes at most ${QBD_LIMITS.customer} characters for a customer name: ${long
        .map((p) => p.item.label)
        .join(
          ", ",
        )}. Type the name your books use for ${long.length === 1 ? "that customer" : "those customers"} under "Customer names in your QuickBooks", then download again.`,
    );
  }
  const invoiceDay = shopDay(ctx.now(), settings.timeZone);
  let iif: string;
  try {
    iif = invoicesIif(
      chosen.map((p) => ({
        docNumber: p.item.docNumber,
        customer: customerOf(p),
        invoiceDay,
        ...invoiceTerms(p.item.paymentTerms, body.dueDays, body.terms),
        memo: invoiceMemo(p.quote),
        itemName: body.itemName || QBD_DEFAULTS.item,
        incomeAccount: body.incomeAccount || QBD_DEFAULTS.incomeAccount,
        billTo: invoiceBillTo(p.quote.customer, billTo.get(customerKey(p.quote.customer)) ?? []),
        lines: p.lines,
      })),
    );
  } catch (e) {
    // Left: an item or income account name longer than Desktop keeps.
    throw badRequest(e instanceof Error ? e.message : "These invoices cannot be written as IIF");
  }
  ctx.logger.info("quickbooks.invoice_batch_iif", { orgId, invoices: chosen.length });
  await recordFileExports(ctx, orgId, userId, "iif", "batch", chosen.map(exported));
  await rememberBooksNames(ctx, orgId, userId, typedList);
  return { bytes: toWindows1252(iif), count: chosen.length };
}
