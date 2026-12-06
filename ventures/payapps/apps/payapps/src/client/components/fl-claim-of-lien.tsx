// Florida's Claim of Lien (Fla. Stat. § 713.08), drafted from the job under the Florida notice log
// (services/payapps/fl-claim-of-lien.ts, packages/lien-waivers/src/fl-lien.ts). The company, the GC,
// the owner, the county, the total value and the amount unpaid from the sent pay apps, the first and
// last days furnished, and the Notice to Owner and copies recorded in the log are filled in; the
// legal description and the notary's county are typed. Printing saves nothing. Crew plan and up,
// like the notices. Once recorded, the day, the clerk's book and page and the day served on the
// owner are saved here (§ 713.08(4)(c)'s 15 days), and the cash page reminds until it is served;
// the day an owner's notice of contest is served on you too, and the panel, cash page and weekly
// email give the lien's end: one year after recording or 60 days after the contest (§ 713.22).
import type { FlClaimOfLienDto } from "@shared/api/types";
import { formatCents } from "@shared/money";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, downloadPost } from "../lib/api";
import { ErrorText } from "./error";

const ROWS: Record<string, number> = {
  lienorAddress: 2,
  workDescription: 2,
  propertyDescription: 3,
};

export function FlClaimOfLienDraft(props: { base: string; savedKey: string }) {
  const { base, savedKey } = props;
  const url = `${base}/notices/fl/claim-of-lien`;
  const q = useQuery({
    queryKey: ["notices", "fl-claim-of-lien", url, savedKey],
    queryFn: () => api<FlClaimOfLienDto>(url),
  });
  const o = q.data;
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!o) return;
    setValues(Object.fromEntries(o.notice.fields.map((f) => [f.key, o.prefill[f.key] ?? ""])));
  }, [o]);

  // The values are read when the button is pressed, from the state the form shows.
  const print = useMutation({
    mutationFn: (sent: Record<string, string>) => {
      const fields: Record<string, string> = {};
      for (const [k, v] of Object.entries(sent)) if (v.trim()) fields[k] = v.trim();
      return downloadPost(
        `${base}/notices/fl/claim-of-lien.pdf`,
        { fields },
        "florida-claim-of-lien.pdf",
      );
    },
  });

  if (q.error) return <ErrorText error={q.error} />;
  if (!o) return null;
  if (!o.enabled) {
    return (
      <p className="text-slate-600">
        The claim of lien, drafted from this job and printed as a PDF, comes with lien waivers and
        notices in the Crew plan and up.
      </p>
    );
  }
  const n = o.notice;
  return (
    <div className="grid gap-2 rounded border border-slate-200 p-2">
      <FlLienRecorded base={base} recorded={o.recorded} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          Claim of lien · {n.citation}
          {o.recordBy ? ` · record by ${o.recordBy}` : ""}
        </p>
        <button type="button" className="btn w-auto" onClick={() => setOpen((v) => !v)}>
          {open ? "Hide the claim of lien" : "Draft the claim of lien"}
        </button>
      </div>
      {open && (
        <div className="grid gap-2">
          <p className="text-slate-600">
            {`Filled from the job: ${formatCents(o.contractSumToDateCents)} contract sum to date on the latest sent pay app as the total value, ${formatCents(o.outstandingCents)} unpaid on the sent pay apps plus ${formatCents(o.retainageHeldCents)} retainage held as the amount unpaid`}
            {o.ownerNoticeServed
              ? ", and the Notice to Owner recorded above"
              : " (no Notice to Owner is recorded above; a subcontractor or supplier needs one served on time)"}
            .{" "}
            {o.recordBy
              ? `The last day furnished is ${o.lastFurnishedOn}, so it must be recorded by ${o.recordBy} (90 calendar days, § 713.08(5)).`
              : "Save the last day furnished on the lien deadline panel to see the day it must be recorded by."}{" "}
            Check every line: it is sworn before a notary, and a wilfully overstated amount can make
            the lien fraudulent. The legal description is yours to type
            {o.location
              ? ` (the job's address on file is ${o.location}; an address alone may not be enough)`
              : ""}
            .
          </p>
          <div className="grid gap-2 sm:grid-cols-2">
            {n.fields.map((f) => (
              <div key={f.key} className={f.type === "multiline" ? "sm:col-span-2" : ""}>
                <label htmlFor={`fl-lien-${f.key}`} className="text-slate-600">
                  {f.label}
                  {f.required ? " *" : ""}
                </label>
                {f.type === "multiline" ? (
                  <textarea
                    id={`fl-lien-${f.key}`}
                    className="input"
                    rows={ROWS[f.key] ?? 2}
                    value={values[f.key] ?? ""}
                    placeholder={f.help}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                ) : (
                  <input
                    id={`fl-lien-${f.key}`}
                    className="input"
                    type={f.type === "date" ? "date" : "text"}
                    value={values[f.key] ?? ""}
                    title={f.help}
                    placeholder={f.help}
                    onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
                  />
                )}
              </div>
            ))}
          </div>
          <div>
            <button
              type="button"
              className="btn w-auto"
              disabled={print.isPending}
              onClick={() => print.mutate(values)}
            >
              Print the claim of lien (PDF)
            </button>
          </div>
          {print.error && <ErrorText error={print.error} />}
          <ul className="list-disc pl-5 text-xs text-slate-600">
            {n.notes.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The claim as the clerk recorded it and the day it was served on the owner (§ 713.08(4)(c)). */
function FlLienRecorded(props: { base: string; recorded: FlClaimOfLienDto["recorded"] }) {
  const { base, recorded } = props;
  const qc = useQueryClient();
  const [recordedOn, setRecordedOn] = useState(recorded?.recordedOn ?? "");
  const [recording, setRecording] = useState(recorded?.recording ?? "");
  const [servedOn, setServedOn] = useState(recorded?.servedOn ?? "");
  const [contestOn, setContestOn] = useState(recorded?.contestServedOn ?? "");
  useEffect(() => {
    setRecordedOn(recorded?.recordedOn ?? "");
    setRecording(recorded?.recording ?? "");
    setServedOn(recorded?.servedOn ?? "");
    setContestOn(recorded?.contestServedOn ?? "");
  }, [recorded?.recordedOn, recorded?.recording, recorded?.servedOn, recorded?.contestServedOn]);
  const save = useMutation({
    mutationFn: (body: {
      recordedOn: string | null;
      recording?: string;
      servedOn?: string | null;
      contestServedOn?: string | null;
    }) => api(`${base}/notices/fl/claim-of-lien/recorded`, { method: "PUT", body }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notices"] }),
  });
  const status = !recorded
    ? "Not recorded yet. Once the clerk records it, save the day here."
    : recorded.servedOn
      ? `Recorded ${recorded.recordedOn}${recorded.recording ? ` (${recorded.recording})` : ""}, served on the owner ${recorded.servedOn}.`
      : `Recorded ${recorded.recordedOn}${recorded.recording ? ` (${recorded.recording})` : ""}. Serve it on the owner by ${recorded.serveBy} (15 days after recording, § 713.08(4)(c)); the cash page reminds you until the day served is saved.`;
  // § 713.22: the lien's life, cut to 60 days by an owner's notice of contest.
  const life = !recorded
    ? null
    : recorded.contestServedOn && recorded.contestSuitBy
      ? `The owner's notice of contest was served on you ${recorded.contestServedOn}: a suit to enforce the lien must be brought by ${recorded.contestSuitBy} (60 days after service, § 713.22(2)) or the lien is extinguished automatically.`
      : `Unless an action to enforce it is begun, the lien ends ${recorded.enforceBy} (1 year after recording, § 713.22(1)); the cash page and weekly email remind you in the last 60 days while money is owed. If the owner serves a notice of contest of lien, save the day served: it cuts the time to sue to 60 days.`;
  return (
    <div className="grid gap-2">
      <p className="text-slate-600" data-testid="fl-lien-recorded-status">
        {status}
      </p>
      {life && (
        <p className="text-slate-600" data-testid="fl-lien-life">
          {life}
        </p>
      )}
      <div className="grid gap-2 sm:grid-cols-4">
        <div>
          <label htmlFor="fl-lien-recorded-on" className="text-slate-600">
            Day recorded by the clerk
          </label>
          <input
            id="fl-lien-recorded-on"
            className="input"
            type="date"
            value={recordedOn}
            onChange={(e) => setRecordedOn(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="fl-lien-recording" className="text-slate-600">
            Book and page or instrument number
          </label>
          <input
            id="fl-lien-recording"
            className="input"
            maxLength={120}
            value={recording}
            placeholder="OR Book 1234, Page 567"
            onChange={(e) => setRecording(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="fl-lien-served-on" className="text-slate-600">
            Day served on the owner
          </label>
          <input
            id="fl-lien-served-on"
            className="input"
            type="date"
            value={servedOn}
            onChange={(e) => setServedOn(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="fl-lien-contest-on" className="text-slate-600">
            Owner's notice of contest served on you
          </label>
          <input
            id="fl-lien-contest-on"
            className="input"
            type="date"
            value={contestOn}
            onChange={(e) => setContestOn(e.target.value)}
          />
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn w-auto"
          disabled={save.isPending || !recordedOn}
          onClick={() =>
            save.mutate({
              recordedOn,
              recording,
              servedOn: servedOn || null,
              contestServedOn: contestOn || null,
            })
          }
        >
          Save the recording
        </button>
        {recorded && (
          <button
            type="button"
            className="btn w-auto"
            disabled={save.isPending}
            onClick={() => save.mutate({ recordedOn: null })}
          >
            Clear
          </button>
        )}
      </div>
      {save.error && <ErrorText error={save.error} />}
    </div>
  );
}
