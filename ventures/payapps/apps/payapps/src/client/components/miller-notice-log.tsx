// Miller Act 90-day notices sent (40 U.S.C. § 3133(b)(2)), under the notice draft on a federal job:
// each notice recorded with how it went, the mail or tracking number and the amount it claimed, and
// its delivery date once the return receipt or carrier record is back. PayApps counts a notice as
// given the day it reached the prime (src/shared/miller-log.ts); once one is delivered on time, the
// job's next Miller Act date becomes the suit's, on the job page, the cash page and the weekly
// email. Each record keeps its own files (the receipts and the proof of delivery). Recording,
// deleting and each file land in the job history. Crew plan and up, like the draft.
import type { MillerNoticeDto } from "@shared/api/types";
import { formatCents, parseDollarsToCents } from "@shared/money";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { localToday } from "../lib/local-today";
import { AttachmentsPanel } from "./attachments";
import { ErrorText } from "./error";

const today = localToday;

export function MillerNoticeLog(props: {
  path: string;
  o: MillerNoticeDto;
  primeDraft: string;
  amountDraft: string;
  onSaved?: () => void | Promise<void>;
}) {
  const { path, o, onSaved } = props;
  const base = `${path}/notices/miller/sends`;
  const qc = useQueryClient();
  const refresh = async () => {
    await qc.invalidateQueries({ queryKey: ["miller-notice"] });
    await onSaved?.();
  };
  const label = (id: string) => o.methods.find((m) => m.id === id)?.label ?? id;

  const blank = () => ({
    recipientNameAddress: props.primeDraft,
    method: "certified-mail",
    sentOn: today(),
    deliveredOn: "",
    tracking: "",
    amount: props.amountDraft,
  });
  const [form, setForm] = useState(blank);
  const [formOpen, setFormOpen] = useState(false);
  const record = useMutation({
    mutationFn: () => {
      const amount = form.amount.trim();
      const cents = amount ? parseDollarsToCents(amount) : null;
      if (amount && cents === null) throw new Error("Enter the amount claimed in dollars");
      return api(base, {
        method: "POST",
        body: {
          recipientNameAddress: form.recipientNameAddress,
          method: form.method,
          sentOn: form.sentOn,
          deliveredOn: form.deliveredOn || null,
          tracking: form.tracking.trim() || null,
          amountClaimedCents: cents,
        },
      });
    },
    onSuccess: () => {
      setFormOpen(false);
      return refresh();
    },
  });
  const delivered = useMutation({
    mutationFn: (v: { id: string; deliveredOn: string | null }) =>
      api(`${base}/${v.id}`, { method: "PATCH", body: { deliveredOn: v.deliveredOn } }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`${base}/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const [deliveredDraft, setDeliveredDraft] = useState<Record<string, string>>({});
  // The one record whose files are open (the panel loads its list when shown).
  const [filesFor, setFilesFor] = useState<string | null>(null);
  const served = form.method === "summons-manner";

  return (
    <div className="mt-3 grid gap-2 border-t pt-3">
      <p className="font-medium">Notices sent</p>
      {o.givenOn ? (
        <p>
          Delivered to the prime on <strong>{o.givenOn}</strong>, within the 90 days. The job's next
          Miller Act date is now the suit's.
        </p>
      ) : (
        <p className="text-slate-600">
          Record the notice once it goes out, and its delivery date when the return receipt or
          tracking record comes back. Until a notice is recorded as delivered on time, the cash page
          and the weekly email keep reminding you of the 90 days.
        </p>
      )}
      {o.sends.length > 0 && (
        <ul className="grid gap-2">
          {o.sends.map((s) => {
            const draft = deliveredDraft[s.id] ?? s.deliveredOn ?? "";
            const needsDelivery = s.method !== "summons-manner";
            return (
              <li
                key={s.id}
                className={`rounded border p-2 ${s.onTime === false ? "border-red-300" : ""}`}
              >
                <p className="whitespace-pre-line">{s.recipientNameAddress}</p>
                <p className="text-slate-600">
                  {label(s.method)}, {s.method === "summons-manner" ? "served" : "sent"} {s.sentOn}
                  {s.deliveredOn ? `, delivered ${s.deliveredOn}` : ""}
                  {s.tracking ? `, ${s.tracking}` : ""}
                  {s.amountClaimedCents !== null
                    ? `, claiming ${formatCents(s.amountClaimedCents)}`
                    : ""}
                  .
                </p>
                <p className={s.onTime === false ? "text-red-700" : "text-slate-600"}>{s.timing}</p>
                <div className="mt-1 flex flex-wrap items-end gap-3">
                  {needsDelivery && (
                    <label>
                      <span className="block text-slate-600">Delivered on</span>
                      <input
                        className="input w-44"
                        type="date"
                        value={draft}
                        onChange={(e) =>
                          setDeliveredDraft((d) => ({ ...d, [s.id]: e.target.value }))
                        }
                      />
                    </label>
                  )}
                  {needsDelivery && draft !== (s.deliveredOn ?? "") && (
                    <button
                      type="button"
                      className="link"
                      disabled={delivered.isPending}
                      onClick={() => delivered.mutate({ id: s.id, deliveredOn: draft || null })}
                    >
                      Save delivery date
                    </button>
                  )}
                  <button
                    type="button"
                    className="link"
                    aria-expanded={filesFor === s.id}
                    onClick={() => setFilesFor(filesFor === s.id ? null : s.id)}
                  >
                    {s.fileCount > 0
                      ? `Receipts and proof (${s.fileCount})`
                      : "Attach receipt or proof"}
                  </button>
                  <button
                    type="button"
                    className="link text-red-700"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          s.fileCount > 0
                            ? `Delete this record of a notice sent and its ${s.fileCount} file${s.fileCount === 1 ? "" : "s"}?`
                            : "Delete this record of a notice sent?",
                        )
                      )
                        remove.mutate(s.id);
                    }}
                  >
                    Delete
                  </button>
                </div>
                {filesFor === s.id && (
                  <div className="mt-2 rounded bg-slate-50 p-2">
                    <AttachmentsPanel
                      base={`${base}/${encodeURIComponent(s.id)}`}
                      holder="millerNotice"
                      embedded
                      onChanged={refresh}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {delivered.error && <ErrorText error={delivered.error} />}
      {remove.error && <ErrorText error={remove.error} />}

      {formOpen ? (
        <div className="grid gap-2 rounded border border-slate-200 p-2 sm:grid-cols-2">
          <label className="sm:col-span-2">
            <span className="block text-slate-600">
              Prime contractor and the address it went to
            </span>
            <textarea
              className="input"
              rows={3}
              value={form.recipientNameAddress}
              onChange={(e) => setForm((f) => ({ ...f, recipientNameAddress: e.target.value }))}
            />
          </label>
          <label className="sm:col-span-2">
            <span className="block text-slate-600">How (§ 3133(b)(2))</span>
            <select
              className="input"
              value={form.method}
              onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
            >
              {o.methods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="block text-slate-600">
              {served ? "Day served" : "Day mailed or sent"}
            </span>
            <input
              className="input"
              type="date"
              value={form.sentOn}
              onChange={(e) => setForm((f) => ({ ...f, sentOn: e.target.value }))}
            />
          </label>
          {!served && (
            <label>
              <span className="block text-slate-600">
                Day delivered (from the receipt, optional)
              </span>
              <input
                className="input"
                type="date"
                value={form.deliveredOn}
                onChange={(e) => setForm((f) => ({ ...f, deliveredOn: e.target.value }))}
              />
            </label>
          )}
          <label>
            <span className="block text-slate-600">
              {served
                ? "Proof of service reference (optional)"
                : "Mail or tracking number (optional)"}
            </span>
            <input
              className="input"
              value={form.tracking}
              maxLength={100}
              onChange={(e) => setForm((f) => ({ ...f, tracking: e.target.value }))}
            />
          </label>
          <label>
            <span className="block text-slate-600">Amount claimed (optional)</span>
            <input
              className="input"
              inputMode="decimal"
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </label>
          <div className="flex gap-2 sm:col-span-2">
            <button
              type="button"
              className="btn"
              disabled={record.isPending}
              onClick={() => record.mutate()}
            >
              Record notice
            </button>
            <button type="button" className="link" onClick={() => setFormOpen(false)}>
              Cancel
            </button>
          </div>
          {record.error && <ErrorText error={record.error} />}
        </div>
      ) : (
        <div>
          <button
            type="button"
            className="btn"
            onClick={() => {
              setForm(blank());
              setFormOpen(true);
            }}
          >
            Record a notice sent
          </button>
        </div>
      )}
      <p className="text-xs text-slate-600">
        Attach the return receipt, the tracking record or the process server's proof to the notice
        it goes with: the statute asks for written, third-party verification of delivery (§
        3133(b)(2)(A)), and it is the first thing a surety asks for. PayApps counts a mailed notice
        from the day it was delivered, not the day it was mailed. Not legal advice.
      </p>
    </div>
  );
}
