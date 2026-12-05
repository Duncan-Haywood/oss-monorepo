// Inventory page: import a sourcing sheet saved as CSV. Preview first (dryRun), then import.
// Receipt files the sheet names in a receipt column are chosen with it; once the rows are in the books,
// each matched file is uploaded to the lot or item the import's plan names (2026-11-29,
// sourcing-row-receipt), one at a time through the purchase-receipt routes.
import { RECEIPT_ACCEPT, receiptKey } from "@shared/receipts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, orgPath, usd } from "../lib/api";
import { count } from "../lib/count";
import { ErrorText } from "../routes/public";
import { uploadReceipt } from "./expense-receipts";

interface SheetReceipt {
  fileName: string;
  purchase: string;
  attach: boolean;
  target: { kind: "lot" | "item"; id: string } | null;
}

interface ReceiptUploads {
  kept: number;
  failed: { fileName: string; purchase: string; reason: string }[];
}

interface SheetSummary {
  dryRun: boolean;
  rowCount: number;
  itemsCreated: number;
  lotsCreated?: { name: string; acquiredDate: string; itemCount: number; note: string }[];
  lotsAlreadyInBooks?: number;
  duplicatesSkipped: number;
  rowsSkipped: number;
  salesLinked: number;
  totalCostCents: number;
  skipped: { line: number; reason: string }[];
  warnings: string[];
  matched: Record<string, string>;
  receipts?: SheetReceipt[];
}

const MAX_BYTES = 5 * 1024 * 1024;

const FIELD_LABELS: Record<string, string> = {
  title: "Item",
  sku: "SKU",
  quantity: "Quantity",
  unitCost: "Unit cost",
  totalCost: "Row total",
  bought: "Date bought",
  status: "Status",
  removed: "Date removed",
  sold: "Date sold (not used)",
  source: "Where bought",
  expected: "Expected price",
  lot: "Lot",
  receipt: "Receipt file",
};

/** The chosen file for each receipt the sheet names, matched by file name without its folder or case. */
function matchReceipts(plan: SheetReceipt[], files: File[]) {
  const byKey = new Map(files.map((f) => [receiptKey(f.name), f]));
  const wanted = plan.filter((r) => r.attach);
  const found = wanted.filter((r) => byKey.has(receiptKey(r.fileName)));
  const missing = wanted.filter((r) => !byKey.has(receiptKey(r.fileName)));
  return { byKey, wanted, found, missing, alreadyInBooks: plan.length - wanted.length };
}

export function SheetImport({ orgId }: { orgId: string }) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
  const [receiptFiles, setReceiptFiles] = useState<File[]>([]);
  const [uploads, setUploads] = useState<ReceiptUploads | null>(null);
  const [uploading, setUploading] = useState<string | null>(null);
  const send = useMutation({
    mutationFn: async (dryRun: boolean) => {
      if (!file) throw new Error("Choose a CSV file");
      if (file.size > MAX_BYTES) throw new Error("File is larger than 5 MB: split the sheet.");
      const csv = await file.text();
      return api<SheetSummary>(orgPath(orgId, "/inventory/items/import"), {
        method: "POST",
        body: { fileName: file.name, csv, dryRun },
      });
    },
    onSuccess: async (s) => {
      if (s.dryRun) return;
      const plan = matchReceipts(s.receipts ?? [], receiptFiles);
      if (plan.found.length > 0) {
        const done: ReceiptUploads = { kept: 0, failed: [] };
        for (const [k, r] of plan.found.entries()) {
          const f = plan.byKey.get(receiptKey(r.fileName));
          if (!f || !r.target) continue;
          setUploading(`Keeping receipt ${k + 1} of ${plan.found.length}: ${f.name}`);
          try {
            await uploadReceipt(orgId, `/inventory/${r.target.kind}s/${r.target.id}`, f);
            done.kept++;
          } catch (e) {
            done.failed.push({
              fileName: f.name,
              purchase: r.purchase,
              reason: e instanceof Error ? e.message : String(e),
            });
          }
        }
        setUploading(null);
        setUploads(done);
      }
      await qc.invalidateQueries();
    },
  });
  const s = send.data;
  const receiptMatch = s?.receipts?.length ? matchReceipts(s.receipts, receiptFiles) : null;
  return (
    <section className="card space-y-2">
      <h2 className="font-medium">Import your sourcing sheet</h2>
      <p className="text-sm text-stone-600">
        Save the spreadsheet you track purchases in as CSV. It needs a date bought, a cost (each or
        for the row) and an item name or SKU; quantity, status ("kept", "donated"), date removed,
        where bought and an expected price are read when present. Rows with the same name in a lot
        column and the same date become one lot (a bin or an estate-sale haul): a cost on only some
        of its rows, or a "lot cost" column, is the lot's total, shared by its items by expected
        price when each has one. Nothing is saved until you press Import, and importing the same
        sheet again adds only new rows.
      </p>
      <label className="block text-sm">
        Sourcing sheet (CSV)
        <input
          className="input"
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            setUploads(null);
            send.reset();
          }}
        />
      </label>
      <label className="block text-sm">
        Receipt files the sheet names (optional)
        <input
          className="input"
          type="file"
          multiple
          accept={RECEIPT_ACCEPT}
          onChange={(e) => {
            setReceiptFiles([...(e.target.files ?? [])]);
            setUploads(null);
            if (!send.data?.dryRun) send.reset();
          }}
        />
        <span className="block text-xs text-stone-500">
          A "Receipt" column with each purchase's photo or PDF file name (IMG_2041.jpg) keeps that
          file with the lot, or with the row's item, as the receipt behind its cost.
        </span>
      </label>
      <div className="space-x-2">
        <button
          className="btn"
          type="button"
          disabled={!file || send.isPending || uploading != null}
          onClick={() => {
            setUploads(null);
            send.mutate(true);
          }}
        >
          Preview
        </button>
        {s?.dryRun && s.itemsCreated > 0 && (
          <button
            className="btn"
            type="button"
            disabled={send.isPending || uploading != null}
            onClick={() => send.mutate(false)}
          >
            Import {count(s.itemsCreated, "item")}
          </button>
        )}
      </div>
      <ErrorText error={send.error} />
      {uploading && (
        <p className="text-sm" role="status">
          {uploading}
        </p>
      )}
      {s && (
        <div className="space-y-1 text-sm">
          <p>
            {s.dryRun ? "Would add" : "Added"} {count(s.itemsCreated, "item")} costing{" "}
            {usd(s.totalCostCents)} from {count(s.rowCount, "row")}. {s.duplicatesSkipped} already
            in your books, {count(s.rowsSkipped, "row")} skipped, {s.salesLinked} earlier{" "}
            {s.salesLinked === 1 ? "sale" : "sales"} {s.dryRun ? "would be" : ""} linked by SKU.
          </p>
          {(s.lotsCreated?.length ?? 0) > 0 && (
            <ul className="list-disc pl-5 text-xs text-stone-600">
              {s.lotsCreated?.map((l) => (
                <li key={`${l.name}|${l.acquiredDate}`}>
                  {count(l.itemCount, "item")}: {l.note}
                </li>
              ))}
            </ul>
          )}
          {(s.lotsAlreadyInBooks ?? 0) > 0 && (
            <p className="text-xs text-stone-500">
              {count(s.lotsAlreadyInBooks ?? 0, "lot")} with the same name and date already in your
              books {s.lotsAlreadyInBooks === 1 ? "was" : "were"} left as{" "}
              {s.lotsAlreadyInBooks === 1 ? "it is" : "they are"}.
            </p>
          )}
          {receiptMatch && (
            <div className="space-y-1">
              {s.dryRun ? (
                <p>
                  {count(receiptMatch.wanted.length, "receipt file")} named for new purchases;{" "}
                  {receiptMatch.found.length} of them among the files you chose
                  {receiptMatch.found.length > 0 ? ", kept with their purchases on import" : ""}.
                </p>
              ) : uploads ? (
                <p>
                  Kept {count(uploads.kept, "receipt")} with {uploads.kept === 1 ? "its" : "their"}{" "}
                  purchases.
                </p>
              ) : null}
              {receiptMatch.missing.length > 0 && (
                <p className="text-xs text-stone-600">
                  Not among the chosen files, so not {s.dryRun ? "to be " : ""}attached:{" "}
                  {receiptMatch.missing
                    .slice(0, 10)
                    .map((r) => r.fileName)
                    .join(", ")}
                  {receiptMatch.missing.length > 10
                    ? `, and ${receiptMatch.missing.length - 10} more`
                    : ""}
                  . {s.dryRun ? "Choose them above before you import, or add" : "Add"} them later
                  from the lot's or item's Receipt button.
                </p>
              )}
              {receiptMatch.alreadyInBooks > 0 && (
                <p className="text-xs text-stone-500">
                  {count(receiptMatch.alreadyInBooks, "receipt")} named on purchases already in your
                  books {receiptMatch.alreadyInBooks === 1 ? "is" : "are"} left alone; add{" "}
                  {receiptMatch.alreadyInBooks === 1 ? "it" : "them"} from the Receipt button.
                </p>
              )}
              {uploads?.failed.map((f) => (
                <p key={`${f.fileName}|${f.purchase}`} className="text-accent-700">
                  {f.fileName} was not kept with {f.purchase}: {f.reason} Add it from the Receipt
                  button.
                </p>
              ))}
            </div>
          )}
          <p className="text-xs text-stone-500">
            Columns read:{" "}
            {Object.entries(s.matched)
              .map(([k, v]) => `${FIELD_LABELS[k] ?? k} ← "${v}"`)
              .join(", ")}
          </p>
          {s.warnings.map((w) => (
            <p key={w} className="text-accent-700">
              {w}
            </p>
          ))}
          {s.skipped.length > 0 && (
            <ul className="list-disc pl-5 text-xs text-stone-600">
              {s.skipped.map((k) => (
                <li key={k.line}>
                  Line {k.line}: {k.reason}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
