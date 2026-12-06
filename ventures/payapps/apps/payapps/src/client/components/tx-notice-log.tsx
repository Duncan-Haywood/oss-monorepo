// Texas notices of claim sent (Tex. Prop. Code §§ 53.056, 53.057), under the notice panel when the
// job's state is TX: whether the job is a residential construction project, saved with the job (it
// turns on the reminder), the months the job's pay apps leave unpaid with each month's notice date
// and who still needs one, and each notice recorded per recipient with how it went (§ 53.003(b)).
// The cash page and the weekly email remind before each month's date. Recording and deleting land
// in the job history. Crew plan and up, like the notice itself. Retainage (part 3): the day this
// company's contract and the original contract ended, saved with the job, give the 30-day retainage
// notice (§ 53.057(a-1)) and the retainage lien affidavit (§ 53.052(d)) dates, and the reminder.
// Part 4: the day the affidavit was filed and its instrument number, saved with the job, stop the
// "must be filed" reminder and give the § 53.055 copies' date (each copy recorded as a notice) and
// the § 53.158(a) suit date. Part 5: each record keeps its own files (the certified mail receipt,
// the return receipt or tracking record, the file-stamped affidavit), and each file lands in the job
// history. Part 6: the lien affidavit for unpaid work (§ 53.052(b)-(c)), dated from the job's last day
// of work, and its filing, which ends the job's Texas lien deadline line and gives its own § 53.055
// copies (recorded as "lien-affidavit-copy") and § 53.158(a) suit date. Part 7: the affidavit itself,
// drafted from the job and the notices recorded here (./tx-lien-affidavit.tsx); the same for the
// retainage lien affidavit (§ 53.052(d)) in the retainage box.
import type { TxNoticeLogDto } from "@shared/api/types";
import { formatCents, parseDollarsToCents } from "@shared/money";
import { txMonthName } from "@shared/tx-notices";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { localToday } from "../lib/local-today";
import { AttachmentsPanel } from "./attachments";
import { ErrorText } from "./error";
import { TxLienAffidavitDraft } from "./tx-lien-affidavit";

const today = localToday;

export function TxNoticeLog(props: { base: string; log: TxNoticeLogDto }) {
  const { base, log } = props;
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["notices"] });
  const label = (id: string, list: { id: string; label: string }[]) =>
    list.find((x) => x.id === id)?.label ?? id;

  const saveKind = useMutation({
    mutationFn: (projectKind: string | null) =>
      api(`${base}/notices/tx/project-kind`, { method: "PUT", body: { projectKind } }),
    onSuccess: refresh,
  });

  const r = log.retainage;
  const [dates, setDates] = useState({
    contractEndedOn: r.contractEndedOn ?? "",
    originalEndedOn: r.originalEndedOn ?? "",
    originalEndedHow: r.originalEndedHow ?? "",
  });
  const saveDates = useMutation({
    mutationFn: () =>
      api(`${base}/notices/tx/retainage-dates`, {
        method: "PUT",
        body: {
          contractEndedOn: dates.contractEndedOn || null,
          originalEndedOn: dates.originalEndedOn || null,
          originalEndedHow: dates.originalEndedOn ? dates.originalEndedHow || null : null,
        },
      }),
    onSuccess: refresh,
  });

  const [filing, setFiling] = useState({
    filedOn: r.filing?.filedOn ?? "",
    recording: r.filing?.recording ?? "",
  });
  const saveFiling = useMutation({
    mutationFn: (clear: boolean) =>
      api(`${base}/notices/tx/affidavit-filing`, {
        method: "PUT",
        body: clear
          ? { filedOn: null, recording: null }
          : { filedOn: filing.filedOn || null, recording: filing.recording.trim() || null },
      }),
    onSuccess: (_d, clear) => {
      if (clear) setFiling({ filedOn: "", recording: "" });
      return refresh();
    },
  });

  const w = log.workAffidavit;
  const [workFiling, setWorkFiling] = useState({
    filedOn: w.filing?.filedOn ?? "",
    recording: w.filing?.recording ?? "",
  });
  const saveWorkFiling = useMutation({
    mutationFn: (clear: boolean) =>
      api(`${base}/notices/tx/lien-affidavit-filing`, {
        method: "PUT",
        body: clear
          ? { filedOn: null, recording: null }
          : {
              filedOn: workFiling.filedOn || null,
              recording: workFiling.recording.trim() || null,
            },
      }),
    onSuccess: (_d, clear) => {
      if (clear) setWorkFiling({ filedOn: "", recording: "" });
      return qc.invalidateQueries();
    },
  });

  const firstMissing = log.unpaidMonths.find((m) => m.missing.length > 0);
  const [form, setForm] = useState({
    kind: "labor-materials",
    workMonth: firstMissing?.workMonth ?? "",
    recipient: "owner",
    recipientNameAddress: log.recipientPrefill.owner ?? "",
    method: "certified-mail",
    sentOn: today(),
    tracking: "",
    amount: "",
  });
  const pickRecipient = (recipient: string) =>
    setForm((f) => ({
      ...f,
      recipient,
      recipientNameAddress:
        log.recipientPrefill[recipient as keyof TxNoticeLogDto["recipientPrefill"]] ?? "",
    }));
  // An amount that does not read ("1,00", "12.345", "-5") blocks the record instead of being
  // dropped or saved at 100 times its size.
  const typedAmount = form.amount.trim() ? parseDollarsToCents(form.amount) : 0;
  const amountInvalid = typedAmount === null || typedAmount < 0;
  const record = useMutation({
    mutationFn: () => {
      const amountCents = form.amount.trim() ? parseDollarsToCents(form.amount) : null;
      return api(`${base}/notices/tx/sends`, {
        method: "POST",
        body: {
          kind: form.kind,
          workMonth: form.kind === "labor-materials" ? form.workMonth || null : null,
          recipient: form.recipient,
          recipientNameAddress: form.recipientNameAddress,
          method: form.method,
          sentOn: form.sentOn,
          tracking: form.tracking.trim() || null,
          amountCents,
        },
      });
    },
    onSuccess: () => {
      setForm((f) => ({ ...f, tracking: "" }));
      return refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`${base}/notices/tx/sends/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  // The one record whose files are open (the panel loads its list when shown).
  const [filesFor, setFilesFor] = useState<string | null>(null);

  return (
    <div className="grid gap-3 border-t pt-3">
      <p className="font-medium">Notices of claim sent (Texas)</p>
      <label>
        <span className="block text-slate-600">
          Track this job's notices (one per month of unpaid work, § 53.056)
        </span>
        <select
          className="input w-auto"
          value={log.projectKind ?? ""}
          disabled={saveKind.isPending}
          onChange={(e) => saveKind.mutate(e.target.value || null)}
        >
          <option value="">Not tracked</option>
          <option value="commercial">Yes: not a residential project (third month)</option>
          <option value="residential">
            Yes: residential construction project, § 53.001(10) (second month)
          </option>
        </select>
      </label>
      {saveKind.error && <ErrorText error={saveKind.error} />}

      {log.projectKind === null ? (
        <p className="text-slate-600">
          Choose one to list the months your pay apps leave unpaid, each with its notice date, and
          to get a reminder on the cash page and in the weekly email before each one.
        </p>
      ) : log.unpaidMonths.length === 0 ? (
        <p className="text-slate-600">
          No sent pay app on this job has a balance, so no month needs a notice of claim now.
        </p>
      ) : (
        <ul className="grid gap-1">
          {log.unpaidMonths.map((m) => (
            <li key={m.workMonth}>
              <strong>{txMonthName(m.workMonth)}</strong> (pay app {m.payAppNumbers.join(", ")},{" "}
              {formatCents(m.unpaidCents)} unpaid): notice by <strong>{m.dueOn}</strong>
              {m.holidays.length > 0 ? ` (moved past ${m.holidays.join(" and ")})` : ""}.{" "}
              {m.missing.length === 0
                ? "Recorded for both."
                : `Not recorded for ${m.missing.map((r) => label(r, log.recipients).toLowerCase()).join(" or ")}.`}
            </li>
          ))}
        </ul>
      )}

      <div className="grid gap-2 rounded border p-2">
        <p className="font-medium">Lien affidavit for unpaid work (§ 53.052(b)-(c))</p>
        <p className="text-slate-600">
          {w.outstandingCents > 0
            ? `${formatCents(w.outstandingCents)} is unpaid on this job's sent pay apps.`
            : "No sent pay app on this job has a balance."}{" "}
          To keep the lien, the affidavit is filed with the county clerk where the job is by the
          15th day of the {log.projectKind === "residential" ? "third" : "fourth"} month after the
          month you last provided labor or materials, then a copy goes to the owner and the original
          contractor within five days (§ 53.055).
        </p>
        {w.affidavit ? (
          <p>
            Last day of work {w.lastFurnishedOn}: file by <strong>{w.affidavit.due}</strong>
            {w.affidavit.holidays.length > 0
              ? ` (moved past ${w.affidavit.holidays.join(" and ")})`
              : ""}
            . The job's lien deadline line on the cash page reminds until the filing is saved here.
          </p>
        ) : (
          <p className="text-slate-600">
            Enter your last day of work in the job's lien deadline panel to get the date. Specially
            fabricated materials not delivered count from the month they would have been (§
            53.052(b)(2)); if that is later, count from it.
          </p>
        )}
        <TxLienAffidavitDraft base={base} savedKey={String(log.sends.length)} />
        <div className="grid gap-2 sm:grid-cols-3">
          <label>
            <span className="block text-slate-600">Day filed with the county clerk</span>
            <input
              className="input"
              type="date"
              value={workFiling.filedOn}
              onChange={(e) => setWorkFiling((f) => ({ ...f, filedOn: e.target.value }))}
            />
          </label>
          <label className="sm:col-span-2">
            <span className="block text-slate-600">Instrument or document number (optional)</span>
            <input
              className="input"
              value={workFiling.recording}
              maxLength={100}
              onChange={(e) => setWorkFiling((f) => ({ ...f, recording: e.target.value }))}
            />
          </label>
        </div>
        <div className="flex gap-3">
          <button
            type="button"
            className="btn w-auto"
            disabled={saveWorkFiling.isPending || !workFiling.filedOn}
            onClick={() => saveWorkFiling.mutate(false)}
          >
            Save filing
          </button>
          {w.filing && (
            <button
              type="button"
              className="link text-red-700"
              disabled={saveWorkFiling.isPending}
              onClick={() => {
                if (
                  window.confirm("Clear the affidavit's filing? The lien deadline line comes back.")
                )
                  saveWorkFiling.mutate(true);
              }}
            >
              Clear
            </button>
          )}
        </div>
        {saveWorkFiling.error && <ErrorText error={saveWorkFiling.error} />}
        {w.filing && (
          <>
            {w.filing.late && w.affidavit && (
              <p className="text-red-700">
                Filed after {w.affidavit.due}, the § 53.052 date. Ask a construction lawyer whether
                the lien holds.
              </p>
            )}
            <p>
              Send a copy of the filed affidavit to the owner and the original contractor by{" "}
              <strong>{w.filing.copyDue}</strong>
              {w.filing.copyHolidays.length > 0
                ? ` (moved past ${w.filing.copyHolidays.join(" and ")})`
                : ""}
              , five days after filing (§ 53.055).{" "}
              {w.filing.copyMissing.length === 0
                ? "Recorded for both."
                : `Record each copy below as "Copy of the filed lien affidavit for unpaid work"; not recorded for ${w.filing.copyMissing.map((x) => label(x, log.recipients).toLowerCase()).join(" or ")}.`}
            </p>
            {w.filing.suitDue ? (
              <p>
                A suit to foreclose the lien must be brought by <strong>{w.filing.suitDue}</strong>,
                the first anniversary of the last day to file (§ 53.158(a)), unless the record owner
                agrees in writing to extend it and the agreement is recorded. The cash page reminds
                60 days ahead while the job's pay apps have a balance.
              </p>
            ) : (
              <p className="text-slate-600">
                Enter your last day of work to get the § 53.158(a) suit date.
              </p>
            )}
          </>
        )}
      </div>

      <div className="grid gap-2 rounded border p-2">
        <p className="font-medium">Retainage (§ 53.057)</p>
        <p className="text-slate-600">
          {r.retainageHeldCents > 0
            ? `${formatCents(r.retainageHeldCents)} retainage is held on this job's latest pay app.`
            : "No retainage is held on this job's latest sent pay app."}{" "}
          The notice of claim for unpaid retainage is due 30 days after your contract is completed,
          terminated or abandoned, or sooner if the original contract is terminated or abandoned.
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          <label>
            <span className="block text-slate-600">Your contract completed or ended</span>
            <input
              className="input"
              type="date"
              value={dates.contractEndedOn}
              onChange={(e) => setDates((d) => ({ ...d, contractEndedOn: e.target.value }))}
            />
          </label>
          <label>
            <span className="block text-slate-600">Original contract (the GC's) ended</span>
            <input
              className="input"
              type="date"
              value={dates.originalEndedOn}
              onChange={(e) => setDates((d) => ({ ...d, originalEndedOn: e.target.value }))}
            />
          </label>
          <label>
            <span className="block text-slate-600">How it ended</span>
            <select
              className="input"
              value={dates.originalEndedHow}
              disabled={!dates.originalEndedOn}
              onChange={(e) => setDates((d) => ({ ...d, originalEndedHow: e.target.value }))}
            >
              <option value="">Choose</option>
              <option value="completed">Completed</option>
              <option value="terminated">Terminated</option>
              <option value="abandoned">Abandoned</option>
            </select>
          </label>
        </div>
        <button
          type="button"
          className="btn w-auto justify-self-start"
          disabled={saveDates.isPending}
          onClick={() => saveDates.mutate()}
        >
          Save dates
        </button>
        {saveDates.error && <ErrorText error={saveDates.error} />}
        {log.projectKind === null && (
          <p className="text-slate-600">
            The cash page and weekly email remind about these dates once the job is tracked above.
          </p>
        )}
        {r.notice ? (
          <p>
            Retainage notice by <strong>{r.notice.due}</strong>
            {r.notice.holidays.length > 0 ? ` (moved past ${r.notice.holidays.join(" and ")})` : ""}
            , 30 days after{" "}
            {r.notice.basis === "original"
              ? "the original contract was terminated or abandoned"
              : "your contract ended"}
            .{" "}
            {r.notice.missing.length === 0
              ? "Recorded for both."
              : `Not recorded for ${r.notice.missing.map((x) => label(x, log.recipients).toLowerCase()).join(" or ")}.`}
          </p>
        ) : (
          <p className="text-slate-600">
            Save the day your contract ended to get the notice date and a reminder.
          </p>
        )}
        {r.affidavit && (
          <p>
            Lien affidavit for retainage, if still unpaid: file with the county clerk by{" "}
            <strong>{r.affidavit.due}</strong>
            {r.affidavit.holidays.length > 0
              ? ` (moved past ${r.affidavit.holidays.join(" and ")})`
              : ""}{" "}
            (§ 53.052(d), the 15th day of the third month after the original contract ended).
          </p>
        )}
        <TxLienAffidavitDraft
          base={base}
          savedKey={`${log.sends.length}:${r.originalEndedOn ?? ""}:${r.originalEndedHow ?? ""}`}
          retainage
        />
        <div className="grid gap-2 border-t pt-2">
          <p className="font-medium">Lien affidavit for retainage filed</p>
          <div className="grid gap-2 sm:grid-cols-3">
            <label>
              <span className="block text-slate-600">Day filed with the county clerk</span>
              <input
                className="input"
                type="date"
                value={filing.filedOn}
                onChange={(e) => setFiling((f) => ({ ...f, filedOn: e.target.value }))}
              />
            </label>
            <label className="sm:col-span-2">
              <span className="block text-slate-600">Instrument or document number (optional)</span>
              <input
                className="input"
                value={filing.recording}
                maxLength={100}
                onChange={(e) => setFiling((f) => ({ ...f, recording: e.target.value }))}
              />
            </label>
          </div>
          <div className="flex gap-3">
            <button
              type="button"
              className="btn w-auto"
              disabled={saveFiling.isPending || !filing.filedOn}
              onClick={() => saveFiling.mutate(false)}
            >
              Save filing
            </button>
            {r.filing && (
              <button
                type="button"
                className="link text-red-700"
                disabled={saveFiling.isPending}
                onClick={() => {
                  if (window.confirm("Clear the affidavit's filing? Its reminder comes back."))
                    saveFiling.mutate(true);
                }}
              >
                Clear
              </button>
            )}
          </div>
          {saveFiling.error && <ErrorText error={saveFiling.error} />}
          {r.filing ? (
            <>
              {r.filing.late && r.affidavit && (
                <p className="text-red-700">
                  Filed after {r.affidavit.due}, the § 53.052(d) date. Ask a construction lawyer
                  whether the retainage lien holds.
                </p>
              )}
              <p>
                Send a copy of the filed affidavit to the owner and the original contractor by{" "}
                <strong>{r.filing.copyDue}</strong>
                {r.filing.copyHolidays.length > 0
                  ? ` (moved past ${r.filing.copyHolidays.join(" and ")})`
                  : ""}
                , five days after filing (§ 53.055).{" "}
                {r.filing.copyMissing.length === 0
                  ? "Recorded for both."
                  : `Record each copy below as "Copy of the filed lien affidavit for retainage"; not recorded for ${r.filing.copyMissing.map((x) => label(x, log.recipients).toLowerCase()).join(" or ")}.`}
              </p>
              {r.filing.suitDue && (
                <p>
                  A suit to foreclose the lien must be brought by{" "}
                  <strong>{r.filing.suitDue}</strong>, the first anniversary of the last day to file
                  (§ 53.158(a)), unless the record owner agrees in writing to extend it and the
                  agreement is recorded. The cash page reminds 60 days ahead while retainage is
                  held.
                </p>
              )}
            </>
          ) : (
            <p className="text-slate-600">
              Once it is filed, save the day here: the reminder to file stops, and the copies'
              five-day date and the suit date follow.
            </p>
          )}
        </div>
      </div>

      {log.sends.length > 0 && (
        <ul className="grid gap-2">
          {log.sends.map((s) => (
            <li key={s.id} className="rounded border p-2">
              <p className="font-medium">
                {s.kind === "retainage"
                  ? "Unpaid retainage"
                  : s.kind === "affidavit-copy"
                    ? "Copy of the filed lien affidavit for retainage"
                    : s.kind === "lien-affidavit-copy"
                      ? "Copy of the filed lien affidavit for unpaid work"
                      : s.workMonth
                        ? `${txMonthName(s.workMonth)} work`
                        : "Unpaid labor or materials"}
                , to {label(s.recipient, log.recipients).toLowerCase()}
                {s.amountCents !== null ? `, ${formatCents(s.amountCents)}` : ""}
              </p>
              <p className="whitespace-pre-line">{s.recipientNameAddress}</p>
              <p className={s.onTime === false ? "text-red-700" : "text-slate-600"}>
                {label(s.method, log.methods)}
                {s.tracking ? `, ${s.tracking}` : ""}. {s.timing}
              </p>
              <div className="flex flex-wrap gap-3">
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
                    base={`${base}/notices/tx/sends/${encodeURIComponent(s.id)}`}
                    holder="txNotice"
                    embedded
                    onChanged={refresh}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {remove.error && <ErrorText error={remove.error} />}

      <details>
        <summary className="cursor-pointer">Record a notice sent</summary>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <label>
            <span className="block text-slate-600">Notice</span>
            <select
              className="input"
              value={form.kind}
              onChange={(e) => setForm((f) => ({ ...f, kind: e.target.value }))}
            >
              <option value="labor-materials">Unpaid labor or materials (§ 53.056)</option>
              <option value="retainage">Unpaid retainage (§ 53.057)</option>
              <option value="lien-affidavit-copy">
                Copy of the filed lien affidavit for unpaid work (§ 53.055)
              </option>
              <option value="affidavit-copy">
                Copy of the filed lien affidavit for retainage (§ 53.055)
              </option>
            </select>
          </label>
          {form.kind === "labor-materials" && (
            <label>
              <span className="block text-slate-600">Month of the unpaid work</span>
              <input
                className="input"
                type="month"
                value={form.workMonth}
                onChange={(e) => setForm((f) => ({ ...f, workMonth: e.target.value }))}
              />
            </label>
          )}
          <label>
            <span className="block text-slate-600">To</span>
            <select
              className="input"
              value={form.recipient}
              onChange={(e) => pickRecipient(e.target.value)}
            >
              {log.recipients.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="block text-slate-600">How (§ 53.003(b))</span>
            <select
              className="input"
              value={form.method}
              onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
            >
              {log.methods.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="sm:col-span-2">
            <span className="block text-slate-600">Name and address it went to</span>
            <textarea
              className="input"
              rows={3}
              value={form.recipientNameAddress}
              onChange={(e) => setForm((f) => ({ ...f, recipientNameAddress: e.target.value }))}
            />
          </label>
          <label>
            <span className="block text-slate-600">
              {form.method === "in-person" ? "Day delivered" : "Day mailed or sent"}
            </span>
            <input
              className="input"
              type="date"
              value={form.sentOn}
              onChange={(e) => setForm((f) => ({ ...f, sentOn: e.target.value }))}
            />
          </label>
          <label>
            <span className="block text-slate-600">Claim amount on the notice (optional)</span>
            <input
              className={`input ${amountInvalid ? "border-red-500" : ""}`}
              inputMode="decimal"
              aria-invalid={amountInvalid}
              value={form.amount}
              onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
            />
          </label>
          {form.method !== "in-person" && (
            <label className="sm:col-span-2">
              <span className="block text-slate-600">
                Certified mail number or tracking number (optional)
              </span>
              <input
                className="input"
                value={form.tracking}
                maxLength={100}
                onChange={(e) => setForm((f) => ({ ...f, tracking: e.target.value }))}
              />
            </label>
          )}
        </div>
        <button
          type="button"
          className="btn mt-2"
          disabled={record.isPending || amountInvalid}
          onClick={() => record.mutate()}
        >
          Record notice
        </button>
        {record.error && <ErrorText error={record.error} />}
      </details>
      <p className="text-xs text-slate-600">
        Each month's work needs its own notice to both the owner and the original contractor. Unpaid
        months are read from the pay apps' periods: a period that spans two months lists both, and
        the balance is not split between them. Keep the certified mail receipt or the carrier's
        proof of receipt. Not legal advice.
      </p>
    </div>
  );
}
