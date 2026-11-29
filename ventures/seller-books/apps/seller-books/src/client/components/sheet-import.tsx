// Inventory page: import a sourcing sheet saved as CSV. Preview first (dryRun), then import.
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api, orgPath, usd } from "../lib/api";
import { count } from "../lib/count";
import { ErrorText } from "../routes/public";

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
};

export function SheetImport({ orgId }: { orgId: string }) {
  const qc = useQueryClient();
  const [file, setFile] = useState<File | null>(null);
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
    onSuccess: (s) => (s.dryRun ? undefined : qc.invalidateQueries()),
  });
  const s = send.data;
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
      <input
        className="input"
        type="file"
        accept=".csv,text/csv"
        onChange={(e) => {
          setFile(e.target.files?.[0] ?? null);
          send.reset();
        }}
      />
      <div className="space-x-2">
        <button
          className="btn"
          type="button"
          disabled={!file || send.isPending}
          onClick={() => send.mutate(true)}
        >
          Preview
        </button>
        {s?.dryRun && s.itemsCreated > 0 && (
          <button
            className="btn"
            type="button"
            disabled={send.isPending}
            onClick={() => send.mutate(false)}
          >
            Import {count(s.itemsCreated, "item")}
          </button>
        )}
      </div>
      <ErrorText error={send.error} />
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
