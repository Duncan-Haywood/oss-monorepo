// A joint check's supplier share in QuickBooks (docs/QUICKBOOKS.md, "Joint checks"): under the
// payment's row in the pay app's QuickBooks panel, the share is sent as a bill payment to the
// supplier, applied to its open bills, out of a bank account the editor picks; or marked as already
// entered there by hand. The whole check goes to the invoice first, as any payment.
import type {
  PayAppQuickBooksDto,
  QuickBooksJointShareOptionsDto,
  QuickBooksPaymentDto,
} from "@shared/api/types";
import { formatCents } from "@shared/money";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import { localDay } from "../lib/local-today";
import { ErrorText } from "./error";

export function JointShareInQuickBooks(props: {
  base: string;
  payment: QuickBooksPaymentDto;
  canSend: boolean;
}) {
  const { base, payment: p } = props;
  const [open, setOpen] = useState(false);
  const qc = useQueryClient();
  const send = useMutation({
    mutationFn: (
      body:
        | { alreadyInQuickBooks: true }
        | { vendorId: string; bankAccountId: string; billIds: string[] },
    ) =>
      api<PayAppQuickBooksDto>(`${base}/payments/${p.paymentId}/quickbooks/joint-share`, {
        method: "POST",
        body,
      }),
    onSuccess: (d) => {
      qc.setQueryData(["pay-app-quickbooks", base], d);
      setOpen(false);
    },
  });
  if (!p.jointPayee || !p.jointPayeeCents) return null;
  const label = `${p.jointPayee}'s share, ${formatCents(p.jointPayeeCents)}`;
  if (p.jointShare) {
    return (
      <p className="text-xs text-slate-600">
        {label}:{" "}
        {p.jointShare.byHand
          ? "entered in QuickBooks by hand"
          : `in QuickBooks as a bill payment to ${p.jointShare.vendorName ?? "the supplier"}${
              p.jointShare.bankAccountName ? ` from ${p.jointShare.bankAccountName}` : ""
            } (${localDay(p.jointShare.sentAt)})`}
        .
      </p>
    );
  }
  if (!props.canSend) {
    return <p className="text-xs text-slate-600">{label}: not in QuickBooks yet.</p>;
  }
  return (
    <div className="text-xs">
      <div className="flex flex-wrap items-baseline gap-2">
        <span className="text-slate-600">{label}: not in QuickBooks yet.</span>
        {!open && (
          <>
            <button
              type="button"
              className="underline"
              disabled={!p.sent}
              title={
                p.sent
                  ? "Pay the supplier's bills in QuickBooks with its share of the check"
                  : "Send the check itself first: the whole check is received on the invoice"
              }
              onClick={() => setOpen(true)}
            >
              Send as a bill payment
            </button>
            <button
              type="button"
              className="underline"
              disabled={send.isPending}
              title="You already recorded the supplier's share in QuickBooks: record that, send nothing"
              onClick={() => send.mutate({ alreadyInQuickBooks: true })}
            >
              Already in QuickBooks
            </button>
          </>
        )}
      </div>
      <ErrorText error={send.error} />
      {open && (
        <JointShareForm
          base={base}
          paymentId={p.paymentId}
          pending={send.isPending}
          onCancel={() => setOpen(false)}
          onSend={(body) => send.mutate(body)}
        />
      )}
    </div>
  );
}

function JointShareForm(props: {
  base: string;
  paymentId: string;
  pending: boolean;
  onCancel: () => void;
  onSend: (body: { vendorId: string; bankAccountId: string; billIds: string[] }) => void;
}) {
  const [vendorId, setVendorId] = useState<string | undefined>(undefined);
  const q = useQuery({
    queryKey: ["joint-share-options", props.base, props.paymentId, vendorId ?? ""],
    queryFn: () =>
      api<QuickBooksJointShareOptionsDto>(
        `${props.base}/payments/${props.paymentId}/quickbooks/joint-share${
          vendorId ? `?vendorId=${encodeURIComponent(vendorId)}` : ""
        }`,
      ),
  });
  const o = q.data;
  const [billIds, setBillIds] = useState<string[]>([]);
  const [bankId, setBankId] = useState("");
  useEffect(() => {
    if (!o) return;
    setBillIds(o.suggestedBillIds);
    if (o.bankAccounts.length === 1) setBankId(o.bankAccounts[0]?.id ?? "");
  }, [o]);
  if (q.isLoading) return <p className="mt-1 text-slate-600">Reading QuickBooks…</p>;
  if (!o) return <ErrorText error={q.error} />;
  const picked = o.bills.filter((b) => billIds.includes(b.id));
  const owed = picked.reduce((s, b) => s + b.balanceCents, 0);
  const shortBy = o.shareCents - owed;
  return (
    <form
      className="mt-2 space-y-2 rounded border border-slate-200 p-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (o.vendorId) props.onSend({ vendorId: o.vendorId, bankAccountId: bankId, billIds });
      }}
    >
      <label className="block">
        <span className="block font-medium">Supplier in QuickBooks</span>
        <select
          className="input"
          value={o.vendorId ?? ""}
          onChange={(e) => setVendorId(e.target.value || undefined)}
        >
          <option value="">Pick the vendor</option>
          {o.vendors.map((v) => (
            <option key={v.id} value={v.id}>
              {v.displayName}
            </option>
          ))}
        </select>
        {!o.matchedVendorId && !vendorId && (
          <span className="block text-slate-600">
            No vendor is named "{o.payee}" in QuickBooks: pick the one it is.
          </span>
        )}
      </label>
      {o.vendorId && (
        <fieldset>
          <legend className="font-medium">Bills the share paid (oldest first)</legend>
          {o.bills.length === 0 ? (
            <p className="text-slate-600">
              This vendor has no open bills in QuickBooks. Enter the supplier's bill there first,
              then come back.
            </p>
          ) : (
            o.bills.map((b) => (
              <label key={b.id} className="flex items-baseline gap-2">
                <input
                  type="checkbox"
                  checked={billIds.includes(b.id)}
                  onChange={(e) =>
                    setBillIds((ids) =>
                      e.target.checked ? [...ids, b.id] : ids.filter((x) => x !== b.id),
                    )
                  }
                />
                <span>
                  {b.docNumber ? `Bill ${b.docNumber}` : "Bill"}
                  {b.txnDate ? ` of ${b.txnDate}` : ""}: {formatCents(b.balanceCents)} open
                  {b.balanceCents !== b.totalCents ? ` of ${formatCents(b.totalCents)}` : ""}
                </span>
              </label>
            ))
          )}
          {picked.length > 0 && shortBy > 0 && (
            <p className="text-amber-700">
              The bills ticked owe {formatCents(owed)}, {formatCents(shortBy)} less than the share.
              Tick more, or enter the rest as a bill in QuickBooks first.
            </p>
          )}
        </fieldset>
      )}
      <label className="block">
        <span className="block font-medium">Paid from</span>
        <select className="input" value={bankId} onChange={(e) => setBankId(e.target.value)}>
          <option value="">Pick the bank account</option>
          {o.bankAccounts.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
        <span className="block text-slate-600">
          The account the whole check was deposited to, so the check in and the share out net to
          what you kept.
        </span>
      </label>
      <div className="flex gap-2">
        <button
          type="submit"
          className="btn"
          disabled={props.pending || !o.vendorId || !bankId || billIds.length === 0 || shortBy > 0}
        >
          Send {formatCents(o.shareCents)} to QuickBooks
        </button>
        <button type="button" className="underline" onClick={props.onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
