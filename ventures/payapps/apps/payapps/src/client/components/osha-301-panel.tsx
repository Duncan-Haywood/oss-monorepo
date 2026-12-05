// The OSHA 301 Injury and Illness Incident Report for one case on the 300 Log, opened from the log
// page (pages/osha-log.tsx). Every numbered field of OSHA's Form 301 under its own number and label
// (src/shared/osha-301.ts); fields 1, 10 and 11 come from the case. Saves the whole report; prints the
// full copy or the case-only copy an authorized employee representative gets.
import type { Osha301Dto } from "@shared/api/types";
import {
  blankOsha301,
  OSHA_301_LABELS,
  OSHA_301_PROMPTS,
  OSHA_301_SECTIONS,
  type Osha301Fields,
} from "@shared/osha-301";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { ErrorText } from "./error";

type TextKey = {
  [K in keyof Osha301Fields]: Osha301Fields[K] extends string | null ? K : never;
}[keyof Osha301Fields];

/** The form as the API body: blank strings go as null, so the server clears them. */
export function osha301Body(f: Osha301Fields): Osha301Fields {
  const out = { ...f };
  for (const [k, v] of Object.entries(out)) {
    if (typeof v === "string" && !v.trim()) (out as Record<string, unknown>)[k] = null;
  }
  return out;
}

function YesNo(props: { label: string; value: boolean | null; set: (v: boolean | null) => void }) {
  return (
    <fieldset className="text-sm">
      <legend className="text-xs font-medium text-slate-600">{props.label}</legend>
      <div className="flex gap-4">
        {(
          [
            ["Yes", true],
            ["No", false],
          ] as const
        ).map(([l, v]) => (
          <label key={l} className="flex items-center gap-1">
            <input
              type="radio"
              checked={props.value === v}
              onChange={() => props.set(v)}
              name={props.label}
            />
            {l}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function Osha301Form(props: { r: Osha301Dto; save: (f: Osha301Fields) => void; busy: boolean }) {
  const { r } = props;
  const [f, setF] = useState<Osha301Fields>({ ...blankOsha301(), ...r.fields });
  const set = <K extends keyof Osha301Fields>(k: K, v: Osha301Fields[K]) =>
    setF((p) => ({ ...p, [k]: v }));
  const input = (k: TextKey, label: string, cls = "", extra: Record<string, unknown> = {}) => (
    <label className={`block text-sm ${cls}`}>
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <input
        className="input w-full"
        value={(f[k] as string | null) ?? ""}
        onChange={(e) => set(k, e.target.value as never)}
        {...extra}
      />
    </label>
  );
  const area = (
    k: "activityBefore" | "whatHappened" | "injuryOrIllness" | "objectOrSubstance",
    n: 14 | 15 | 16 | 17,
  ) => (
    <label className="block text-sm">
      <span className="text-xs font-medium text-slate-600">
        {n}) {OSHA_301_LABELS[n]}
      </span>
      <span className="block text-xs text-slate-500">{OSHA_301_PROMPTS[n]}</span>
      <textarea
        className="input w-full"
        rows={2}
        value={f[k] ?? ""}
        onChange={(e) => set(k, e.target.value)}
      />
    </label>
  );
  const date = (k: "dateOfBirth" | "dateHired" | "dateOfDeath" | "completedOn", label: string) => (
    <label className="block text-sm">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <input
        type="date"
        className="input w-full"
        value={f[k] ?? ""}
        onChange={(e) => set(k, e.target.value || null)}
      />
    </label>
  );
  const time = (k: "timeBeganWork" | "timeOfEvent", label: string) => (
    <label className="block text-sm">
      <span className="text-xs font-medium text-slate-600">{label}</span>
      <input
        type="time"
        className="input w-full"
        value={f[k] ?? ""}
        onChange={(e) => set(k, e.target.value || null)}
      />
    </label>
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        props.save(osha301Body(f));
      }}
    >
      <fieldset className="space-y-2">
        <legend className="font-medium">{OSHA_301_SECTIONS.employee}</legend>
        <p className="text-sm">
          <span className="text-xs text-slate-600">1) {OSHA_301_LABELS[1]}: </span>
          {r.employeeName}
        </p>
        <div className="grid gap-2 sm:grid-cols-4">
          {input("employeeStreet", `2) ${OSHA_301_LABELS[2]}`, "sm:col-span-2")}
          {input("employeeCity", "City")}
          <div className="grid grid-cols-2 gap-2">
            {input("employeeState", "State", "", { maxLength: 2 })}
            {input("employeeZip", "ZIP", "", { inputMode: "numeric" })}
          </div>
          {date("dateOfBirth", `3) ${OSHA_301_LABELS[3]}`)}
          {date("dateHired", `4) ${OSHA_301_LABELS[4]}`)}
          <fieldset className="text-sm">
            <legend className="text-xs font-medium text-slate-600">5)</legend>
            <div className="flex gap-4">
              {(["male", "female"] as const).map((s) => (
                <label key={s} className="flex items-center gap-1">
                  <input
                    type="radio"
                    name="osha301-sex"
                    checked={f.sex === s}
                    onChange={() => set("sex", s)}
                  />
                  {s === "male" ? "Male" : "Female"}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="font-medium">{OSHA_301_SECTIONS.physician}</legend>
        {input("physicianName", `6) ${OSHA_301_LABELS[6]}`)}
        <YesNo
          label={`7) Was treatment given away from the worksite?`}
          value={f.treatedAwayFromWorksite}
          set={(v) => set("treatedAwayFromWorksite", v)}
        />
        {f.treatedAwayFromWorksite && (
          <div className="grid gap-2 sm:grid-cols-4">
            {input("facilityName", "Facility", "sm:col-span-4")}
            {input("facilityStreet", "Street", "sm:col-span-2")}
            {input("facilityCity", "City")}
            <div className="grid grid-cols-2 gap-2">
              {input("facilityState", "State", "", { maxLength: 2 })}
              {input("facilityZip", "ZIP", "", { inputMode: "numeric" })}
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-6">
          <YesNo
            label={`8) ${OSHA_301_LABELS[8]}`}
            value={f.emergencyRoom}
            set={(v) => set("emergencyRoom", v)}
          />
          <YesNo
            label={`9) ${OSHA_301_LABELS[9]}`}
            value={f.hospitalizedOvernight}
            set={(v) => set("hospitalizedOvernight", v)}
          />
        </div>
        {f.hospitalizedOvernight && (
          <p className="text-sm text-amber-800">
            An in-patient hospitalization must be reported to OSHA within 24 hours (§ 1904.39),
            separately from this form.
          </p>
        )}
      </fieldset>

      <fieldset className="space-y-2">
        <legend className="font-medium">{OSHA_301_SECTIONS.case}</legend>
        <p className="text-sm">
          <span className="text-xs text-slate-600">10) {OSHA_301_LABELS[10]}: </span>
          {r.caseNumber}
          <span className="ml-4 text-xs text-slate-600">11) {OSHA_301_LABELS[11]}: </span>
          {r.occurredOn}
        </p>
        <div className="grid gap-2 sm:grid-cols-3">
          {time("timeBeganWork", `12) ${OSHA_301_LABELS[12]}`)}
          {time("timeOfEvent", `13) ${OSHA_301_LABELS[13]}`)}
          <label className="flex items-end gap-2 pb-2 text-sm">
            <input
              type="checkbox"
              checked={f.timeCannotBeDetermined}
              onChange={(e) => {
                set("timeCannotBeDetermined", e.target.checked);
                if (e.target.checked) set("timeOfEvent", null);
              }}
            />
            Check if time cannot be determined
          </label>
        </div>
        <p className="text-xs text-slate-500">
          On the log: “{r.logDescription}”. Fields 14 to 17: no names, phone numbers or Social
          Security numbers of the workers involved.
          {r.privacyReason &&
            " This is a privacy concern case: you may describe it with discretion, enough to show the cause and how serious it is (§ 1904.29(b)(9))."}
        </p>
        {area("activityBefore", 14)}
        {area("whatHappened", 15)}
        {area("injuryOrIllness", 16)}
        {area("objectOrSubstance", 17)}
        {r.outcome === "death" && date("dateOfDeath", `18) ${OSHA_301_LABELS[18]} Date of death`)}
      </fieldset>

      <fieldset className="grid gap-2 sm:grid-cols-4">
        <legend className="font-medium">Completed by</legend>
        {input("completedBy", "Completed by")}
        {input("completedTitle", "Title")}
        {input("completedPhone", "Phone", "", { type: "tel" })}
        {date("completedOn", "Date")}
      </fieldset>

      <button type="submit" className="btn" disabled={props.busy}>
        Save the 301
      </button>
    </form>
  );
}

export function Osha301Panel(props: { base: string; caseId: string; onClose: () => void }) {
  const qc = useQueryClient();
  const url = `${props.base}/cases/${props.caseId}/incident-report`;
  const q = useQuery({ queryKey: ["osha-301", url], queryFn: () => api<Osha301Dto>(url) });
  const save = useMutation({
    mutationFn: (body: Osha301Fields) => api<Osha301Dto>(url, { method: "PUT", body }),
    onSuccess: (d) => qc.setQueryData(["osha-301", url], d),
  });
  if (q.error) return <ErrorText error={q.error} />;
  if (!q.data) return <p className="text-sm text-slate-500">Loading…</p>;
  const r = q.data;
  return (
    <section className="card space-y-3" aria-label={`OSHA 301 for case ${r.caseNumber}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">
            Incident report (OSHA 301), case {r.caseNumber}: {r.employeeName}
          </h2>
          <p className="text-sm text-slate-600">
            Fill this in within seven calendar days of learning of the case, as you would OSHA's
            Form 301; the printout carries every field of the form under its number. Give the
            employee a copy by the end of the next business day if they ask, and an authorized
            employee representative the case section within 7 calendar days (§ 1904.35).
          </p>
        </div>
        <button type="button" className="btn-secondary" onClick={props.onClose}>
          Close
        </button>
      </div>
      {r.saved ? (
        <p className="text-sm">
          <a className="underline" href={`${url}.pdf`}>
            Download the 301 (PDF)
          </a>{" "}
          ·{" "}
          <a className="underline" href={`${url}.pdf?copy=representative`}>
            Case section only, for an employee representative (PDF)
          </a>
        </p>
      ) : (
        <p className="text-sm text-slate-500">Not saved yet.</p>
      )}
      {r.missing.length > 0 && (
        <p className="text-sm text-amber-800">Still blank: {r.missing.join("; ")}.</p>
      )}
      {r.warnings.map((w) => (
        <p key={w} className="text-sm text-amber-800">
          {w}
        </p>
      ))}
      <Osha301Form
        key={r.updatedAt ?? "new"}
        r={r}
        save={(f) => save.mutate(f)}
        busy={save.isPending}
      />
      {save.error && <ErrorText error={save.error} />}
      {save.isSuccess && <p className="text-sm text-green-700">Saved.</p>}
    </section>
  );
}
