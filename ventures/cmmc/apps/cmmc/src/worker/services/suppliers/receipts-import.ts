// Receiving log import: a parsed receiving log (src/shared/receipts-import.ts) matched to the org's
// suppliers and written in one D1 batch with one audit entry. A supplier is matched by name (case,
// spacing and punctuation ignored); a row whose supplier is not on the Suppliers tab is left out, and
// the preview names each such supplier once, since a receiving row never creates a supplier (the
// approved supplier list is its own record). A delivery already in the log (same supplier, PO, item,
// date received and quantity) is left as it is, so importing the same log twice, or this log's own
// export, changes nothing. Recording needs the quality plan, as the form does; the preview works on
// every plan.

import type { DateOrder } from "@shared/controls/poam-import";
import {
  planReceiptImport,
  type ReceiptImportIssue,
  type ReceiptImportPlan,
  type ReceiptImportRow,
  receiptKey,
} from "@shared/receipts-import";
import { daysLate, MAX_RECEIPTS_PER_ORG } from "@shared/supplier-receipts";
import { supplierKey } from "@shared/suppliers-import";
import { eq } from "drizzle-orm";
import type { AppContext } from "../../context";
import { supplier, supplierReceipt } from "../../db/schema";
import { conflict } from "../../lib/errors";
import { newId } from "../../lib/ids";
import { audit } from "../audit";
import { assertQualityPlan } from "../billing";
import { listReceiptRows } from "./receipts";

export interface ReceiptImportChange {
  line: number;
  supplierId: string;
  /** The supplier's name as the Suppliers tab has it. */
  supplierName: string;
  poRef: string;
  item: string;
  dueOn: string | null;
  receivedOn: string;
  /** Days after the promised date (0 or less is on time); null with no promised date. */
  daysLate: number | null;
  quantity: number;
  rejectedQty: number;
  rejectedFrom: ReceiptImportRow["rejectedFrom"];
  ncrRef: string;
}

export interface ReceiptImportPreview {
  columns: ReceiptImportPlan["columns"];
  dates: ReceiptImportPlan["dates"];
  changes: ReceiptImportChange[];
  /** Rows already in the log: left as they are. */
  alreadyListed: number;
  /** Suppliers named in the file and not on the Suppliers tab, with how many rows each. */
  unknownSuppliers: { name: string; rows: number }[];
  issues: ReceiptImportIssue[];
  existing: number;
  max: number;
  applied: boolean;
}

type Planned = ReceiptImportChange & { notes: string };

async function match(ctx: AppContext, orgId: string, csv: string, dateOrder?: DateOrder) {
  const today = ctx.now().toISOString().slice(0, 10);
  const plan = planReceiptImport(csv, today, dateOrder);
  const [suppliers, existing] = await Promise.all([
    ctx.db
      .select({ id: supplier.id, name: supplier.name })
      .from(supplier)
      .where(eq(supplier.orgId, orgId))
      .all(),
    listReceiptRows(ctx, orgId),
  ]);
  const byKey = new Map(suppliers.map((s) => [supplierKey(s.name), s]));
  const listed = new Set(existing.map((r) => receiptKey(r)));
  const issues = [...plan.issues];
  const unknown = new Map<string, { name: string; rows: number; lines: number[] }>();
  let alreadyListed = 0;
  const planned: Planned[] = [];
  for (const row of plan.rows) {
    const s = byKey.get(supplierKey(row.supplierName));
    if (!s) {
      const k = supplierKey(row.supplierName);
      const u = unknown.get(k) ?? { name: row.supplierName, rows: 0, lines: [] };
      u.rows++;
      u.lines.push(row.line);
      unknown.set(k, u);
      continue;
    }
    // Keyed on the tab's own name, so "ACME METALS" in the file finds "Acme Metals" already logged.
    if (listed.has(receiptKey({ ...row, supplierName: s.name }))) {
      alreadyListed++;
      continue;
    }
    planned.push({
      line: row.line,
      supplierId: s.id,
      supplierName: s.name,
      poRef: row.poRef,
      item: row.item,
      dueOn: row.dueOn,
      receivedOn: row.receivedOn,
      daysLate: daysLate(row),
      quantity: row.quantity,
      rejectedQty: row.rejectedQty,
      rejectedFrom: row.rejectedFrom,
      ncrRef: row.ncrRef,
      notes: row.notes,
    });
  }
  const unknownSuppliers = [...unknown.values()].sort(
    (a, b) => b.rows - a.rows || a.name.localeCompare(b.name),
  );
  for (const u of unknownSuppliers) {
    const lines =
      u.lines.length > 5 ? `${u.lines.slice(0, 5).join(", ")} and more` : u.lines.join(", ");
    issues.push({
      line: null,
      message: `"${u.name.slice(0, 80)}" is not on the Suppliers tab, so its ${u.rows} ${u.rows === 1 ? "row is" : "rows are"} left out (line ${lines}). Add the supplier (or import your supplier list), or rename it in the file to match, and import again.`,
    });
  }
  if (existing.length + planned.length > MAX_RECEIPTS_PER_ORG)
    issues.unshift({
      line: null,
      message: `The receiving log holds at most ${MAX_RECEIPTS_PER_ORG} receipts: ${existing.length} are here and the file adds ${planned.length}. Import fewer rows.`,
    });
  const preview: ReceiptImportPreview = {
    columns: plan.columns,
    dates: plan.dates,
    changes: planned.map(({ notes: _notes, ...c }) => c),
    alreadyListed,
    unknownSuppliers: unknownSuppliers.map(({ name, rows }) => ({ name, rows })),
    issues,
    existing: existing.length,
    max: MAX_RECEIPTS_PER_ORG,
    applied: false,
  };
  return { preview, planned };
}

export async function previewReceiptImport(
  ctx: AppContext,
  orgId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<ReceiptImportPreview> {
  return (await match(ctx, orgId, csv, dateOrder)).preview;
}

export async function applyReceiptImport(
  ctx: AppContext,
  orgId: string,
  actorUserId: string,
  csv: string,
  dateOrder?: DateOrder,
): Promise<ReceiptImportPreview> {
  await assertQualityPlan(ctx, orgId);
  const { preview, planned } = await match(ctx, orgId, csv, dateOrder);
  if (!planned.length) return preview;
  if (preview.existing + planned.length > MAX_RECEIPTS_PER_ORG)
    throw conflict(`The receiving log holds at most ${MAX_RECEIPTS_PER_ORG} receipts.`);
  const values: (typeof supplierReceipt.$inferInsert)[] = planned.map((p) => ({
    id: newId("rcv"),
    orgId,
    supplierId: p.supplierId,
    poRef: p.poRef,
    item: p.item,
    dueOn: p.dueOn,
    receivedOn: p.receivedOn,
    quantity: p.quantity,
    rejectedQty: p.rejectedQty,
    ncrRef: p.ncrRef,
    notes: p.notes,
    createdBy: actorUserId,
  }));
  // About 14 bound values a receipt; D1 allows 100 per statement.
  const statements = [];
  for (let i = 0; i < values.length; i += 6)
    statements.push(ctx.db.insert(supplierReceipt).values(values.slice(i, i + 6)));
  const [first, ...rest] = statements;
  if (first) await ctx.db.batch([first, ...rest]);
  await audit(ctx, {
    orgId,
    actorUserId,
    action: "supplier_receipt.import",
    targetType: "supplier_receipt",
    targetId: `new:${values.length}`,
  });
  return { ...preview, applied: true };
}
