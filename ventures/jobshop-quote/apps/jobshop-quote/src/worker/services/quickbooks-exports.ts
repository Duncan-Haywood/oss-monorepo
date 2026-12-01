// Which won quotes went into a QuickBooks import file (docs/QUICKBOOKS.md, "Which quotes went into
// a file"). Every Online CSV and Desktop IIF download, from the quote page or the quote log's batch
// card, records each quote it carried: format, invoice number, total, who and when. The batch card
// then leaves those quotes unticked and says when they went, so the weekly bookkeeper does not
// import a quote twice.
//
// Rules:
// - A download is not an import (the file may never reach QuickBooks, or the import may fail), so
//   the record is a reminder, never a refusal: the quote can still be ticked and downloaded again,
//   and the newer download replaces the record.
// - Written only after the file is built, so a refused download records nothing.
// - D1 binds at most 100 parameters a statement: rows go in slices of 12 (8 columns each), all in
//   one batch, so a 100-invoice file is 9 statements.
// - Logs carry ids and counts, never customer names or amounts.

import type { QuickBooksFileExportDto } from "@shared/api";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { AppContext } from "../context";
import { allInChunks, chunks } from "../db/in-chunks";
import { qboFileExports, user } from "../db/schema";

export type ExportFormat = "csv" | "iif";

/** Rows a statement: 12 rows × 8 columns = 96 bound parameters, under D1's 100. */
const ROWS_PER_STATEMENT = 12;

export interface ExportedInvoice {
  quoteId: string;
  docNumber: string;
  totalCents: number;
}

/** Records that these quotes went into one file just now (replacing any earlier record). */
export async function recordFileExports(
  ctx: AppContext,
  orgId: string,
  userId: string | null,
  format: ExportFormat,
  source: "single" | "batch",
  invoices: readonly ExportedInvoice[],
): Promise<void> {
  if (invoices.length === 0) return;
  const exportedAt = ctx.now();
  const statements = chunks(invoices, ROWS_PER_STATEMENT).map((slice) =>
    ctx.db
      .insert(qboFileExports)
      .values(
        slice.map((i) => ({
          quoteId: i.quoteId,
          orgId,
          format,
          docNumber: i.docNumber,
          totalCents: i.totalCents,
          source,
          exportedBy: userId,
          exportedAt,
        })),
      )
      .onConflictDoUpdate({
        target: qboFileExports.quoteId,
        // Only this shop's row: a quote id is the primary key, and quotes never change shop.
        where: eq(qboFileExports.orgId, orgId),
        set: {
          format: sql`excluded.format`,
          docNumber: sql`excluded.doc_number`,
          totalCents: sql`excluded.total_cents`,
          source: sql`excluded.source`,
          exportedBy: sql`excluded.exported_by`,
          exportedAt: sql`excluded.exported_at`,
        },
      }),
  );
  const [first, ...rest] = statements;
  if (first) await ctx.db.batch([first, ...rest]);
  ctx.logger.info("quickbooks.file_export_recorded", {
    orgId,
    format,
    source,
    invoices: invoices.length,
  });
}

/** The latest file each of these quotes went into, keyed by quote id. */
export async function fileExportsFor(
  ctx: AppContext,
  orgId: string,
  quoteIds: readonly string[],
): Promise<Map<string, QuickBooksFileExportDto>> {
  const rows = await allInChunks(quoteIds, (slice) =>
    ctx.db
      .select({
        quoteId: qboFileExports.quoteId,
        format: qboFileExports.format,
        docNumber: qboFileExports.docNumber,
        totalCents: qboFileExports.totalCents,
        exportedAt: qboFileExports.exportedAt,
        byName: user.name,
      })
      .from(qboFileExports)
      .leftJoin(user, eq(user.id, qboFileExports.exportedBy))
      .where(and(eq(qboFileExports.orgId, orgId), inArray(qboFileExports.quoteId, slice)))
      .all(),
  );
  return new Map(
    rows.map((r) => [
      r.quoteId,
      {
        format: r.format === "iif" ? "iif" : "csv",
        docNumber: r.docNumber,
        totalCents: r.totalCents,
        exportedAt: r.exportedAt.toISOString(),
        exportedByName: r.byName ?? null,
      },
    ]),
  );
}

/**
 * Clears a quote's file record ("not imported"): the bookkeeper's import failed or the file was
 * never used, so the batch card ticks the quote again by default. Only this shop's row; a quote
 * with no record is a no-op, so a double click or a stale page does no harm. The quote itself is
 * checked by the caller (a quote of another shop is a 404 before this runs).
 */
export async function clearFileExport(
  ctx: AppContext,
  orgId: string,
  quoteId: string,
): Promise<boolean> {
  const removed = await ctx.db
    .delete(qboFileExports)
    .where(and(eq(qboFileExports.orgId, orgId), eq(qboFileExports.quoteId, quoteId)))
    .returning({ quoteId: qboFileExports.quoteId })
    .all();
  ctx.logger.info("quickbooks.file_export_cleared", { orgId, quoteId, removed: removed.length });
  return removed.length > 0;
}
