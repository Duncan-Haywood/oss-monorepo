// The receipts on one expense, lot or item (shared/receipts.ts): list, download, add and delete. The file goes up as
// the request body with its name in the query; the browser checks the type and size first so a wrong
// file is named before it is sent, and the worker checks both again plus the file's first bytes.
import {
  checkReceipt,
  MAX_RECEIPT_BYTES,
  MAX_RECEIPTS_PER_EXPENSE,
  MAX_RECEIPTS_PER_PURCHASE,
  megabytes,
  RECEIPT_ACCEPT,
} from "@shared/receipts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ApiError, api, orgPath } from "../lib/api";
import { apiUrl } from "../lib/base-path";

interface Receipt {
  id: string;
  fileName: string;
  contentType: string;
  size: number;
  /** A record put together after the fact, not the seller's or vendor's own receipt. */
  rebuilt?: boolean;
}

/** One receipt file sent to an expense, lot or item (`base`, e.g. "/inventory/lots/<id>"). */
export async function uploadReceipt(
  orgId: string,
  base: string,
  file: File,
  opts: { rebuilt?: boolean } = {},
): Promise<Receipt> {
  if (file.size > MAX_RECEIPT_BYTES) {
    throw new Error(
      `A receipt can be up to ${megabytes(MAX_RECEIPT_BYTES)}; ${file.name} is ${megabytes(file.size)}.`,
    );
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkReceipt(file.name, bytes);
  if (!check.ok) throw new Error(check.reason);
  const res = await fetch(
    apiUrl(
      orgPath(
        orgId,
        `${base}/receipts?name=${encodeURIComponent(file.name)}${opts.rebuilt ? "&rebuilt=1" : ""}`,
      ),
    ),
    {
      method: "POST",
      credentials: "include",
      headers: { Accept: "application/json", "Content-Type": "application/octet-stream" },
      body: bytes,
    },
  );
  const data = (await res.json().catch(() => ({}))) as {
    error?: { code?: string; message?: string };
  };
  if (!res.ok) {
    throw new ApiError(
      res.status,
      data.error?.code ?? "http_error",
      data.error?.message ?? res.statusText,
    );
  }
  return data as unknown as Receipt;
}

export function ExpenseReceipts({
  orgId,
  expenseId,
  canEdit,
}: {
  orgId: string;
  expenseId: string;
  canEdit: boolean;
}) {
  return (
    <Receipts
      orgId={orgId}
      base={`/expenses/${expenseId}`}
      canEdit={canEdit}
      max={MAX_RECEIPTS_PER_EXPENSE}
      what="expense"
      listKeys={["expenses"]}
      rebuiltOption="expense"
    />
  );
}

/** Receipts on a lot (covering every item in it) or on an item bought on its own. */
export function PurchaseReceipts({
  orgId,
  target,
  canEdit,
}: {
  orgId: string;
  target: { kind: "lot" | "item"; id: string };
  canEdit: boolean;
}) {
  return (
    <Receipts
      orgId={orgId}
      base={`/inventory/${target.kind}s/${target.id}`}
      canEdit={canEdit}
      max={MAX_RECEIPTS_PER_PURCHASE}
      what={target.kind}
      listKeys={["lots", "items"]}
      rebuiltOption="purchase"
    />
  );
}

function Receipts({
  orgId,
  base,
  canEdit,
  max,
  what,
  listKeys,
  rebuiltOption,
}: {
  orgId: string;
  base: string;
  canEdit: boolean;
  max: number;
  what: string;
  /** The lists that show a receipt count, refreshed after a change. */
  listKeys: string[];
  /**
   * Offer to mark a file as a rebuilt record: on purchase receipts (rebuilt-receipt-label) and expense
   * receipts (expense-receipt-rebuilt); the value picks the words.
   */
  rebuiltOption?: "purchase" | "expense";
}) {
  const qc = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [rebuilt, setRebuilt] = useState(false);
  const refresh = () =>
    qc
      .invalidateQueries({ queryKey: ["receipts", orgId] })
      .then(() => Promise.all(listKeys.map((k) => qc.invalidateQueries({ queryKey: [k, orgId] }))));
  const list = useQuery({
    queryKey: ["receipts", orgId, base],
    queryFn: () => api<{ items: Receipt[] }>(orgPath(orgId, `${base}/receipts`)),
  });
  const add = useMutation({
    mutationFn: async (files: File[]) => {
      for (const f of files) await uploadReceipt(orgId, base, f, { rebuilt });
    },
    onMutate: () => setError(null),
    onError: (e) => setError(e instanceof Error ? e.message : String(e)),
    onSettled: () => {
      if (input.current) input.current.value = "";
      setRebuilt(false);
      return refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(orgPath(orgId, `${base}/receipts/${id}`), { method: "DELETE" }),
    onSettled: refresh,
  });
  const mark = useMutation({
    mutationFn: (r: { id: string; rebuilt: boolean }) =>
      api(orgPath(orgId, `${base}/receipts/${r.id}`), {
        method: "PATCH",
        body: { rebuilt: r.rebuilt },
      }),
    onError: (e) => setError(e instanceof Error ? e.message : String(e)),
    onSettled: refresh,
  });
  const items = list.data?.items ?? [];
  const full = items.length >= max;
  return (
    <div className="space-y-2 text-sm">
      {items.length === 0 && !list.isLoading && (
        <p className="text-stone-600">No receipt on this {what} yet.</p>
      )}
      <ul className="space-y-1">
        {items.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2">
            <a className="underline" href={apiUrl(orgPath(orgId, `${base}/receipts/${r.id}`))}>
              {r.fileName}
            </a>
            <span className="text-xs text-stone-500">{megabytes(r.size)}</span>
            {r.rebuilt && (
              <span
                className="rounded bg-amber-100 px-1.5 text-xs text-amber-900"
                title={
                  rebuiltOption === "expense"
                    ? "A record put together after the expense, not the vendor's receipt"
                    : "A record put together after the purchase, not the seller's receipt"
                }
              >
                Rebuilt record
              </span>
            )}
            {canEdit && rebuiltOption && (
              <button
                type="button"
                className="text-xs underline"
                disabled={mark.isPending}
                onClick={() => mark.mutate({ id: r.id, rebuilt: !r.rebuilt })}
              >
                {r.rebuilt ? "Not rebuilt" : "Mark rebuilt"}
              </button>
            )}
            {canEdit && (
              <button
                type="button"
                className="text-xs text-red-700 underline"
                disabled={remove.isPending}
                onClick={() => remove.mutate(r.id)}
              >
                Delete
              </button>
            )}
          </li>
        ))}
      </ul>
      {canEdit && !full && (
        <label className="inline-flex items-center gap-2">
          <span className="btn">{add.isPending ? "Uploading…" : "Add receipt"}</span>
          <input
            ref={input}
            className="sr-only"
            type="file"
            accept={RECEIPT_ACCEPT}
            multiple
            disabled={add.isPending}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])];
              if (files.length > 0) add.mutate(files);
            }}
          />
          <span className="text-xs text-stone-500">
            PDF or photo (JPEG, PNG, WebP, HEIC), up to {megabytes(MAX_RECEIPT_BYTES)}
          </span>
        </label>
      )}
      {canEdit && !full && rebuiltOption && (
        <label className="flex items-start gap-2 text-xs text-stone-600">
          <input
            type="checkbox"
            checked={rebuilt}
            disabled={add.isPending}
            onChange={(e) => setRebuilt(e.target.checked)}
          />
          {rebuiltOption === "expense" ? (
            <span>
              Rebuilt record: no receipt from the vendor, so this is what I put together after the
              expense (a card or bank statement line, the order confirmation, a dated note of what
              it was for). The year-end ZIP names it as one.
            </span>
          ) : (
            <span>
              Rebuilt record: no receipt from the seller, so this is what I put together after the
              purchase (a statement line, the sale's listing, photos, a dated note). The year-end
              ZIP names it as one.
            </span>
          )}
        </label>
      )}
      {full && (
        <p className="text-xs text-stone-500">
          {max} receipts is the most one {what} can carry.
        </p>
      )}
      {error && <p className="text-sm text-red-700">{error}</p>}
    </div>
  );
}
