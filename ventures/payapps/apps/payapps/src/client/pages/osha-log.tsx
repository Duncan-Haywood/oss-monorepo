// /orgs/$orgId/osha-log: the company's OSHA 300 Log and 300A summary (29 CFR part 1904; rules and
// quotes in src/shared/osha-log.ts). One log for the company, every job's cases on it. PayApps keeps
// what the user types; whether a case is recordable is the employer's call, and the page says so.
// Editors only: the cases are health information about employees.
import type { OshaCaseDto, OshaLogDto, OshaYearDto, ProjectDto } from "@shared/api/types";
import {
  OSHA_CASE_TYPE_LABELS,
  OSHA_CASE_TYPES,
  OSHA_DAY_CAP,
  OSHA_OUTCOME_LABELS,
  OSHA_OUTCOMES,
  OSHA_PRIVACY_REASON_LABELS,
  OSHA_PRIVACY_REASONS,
  type OshaCaseType,
  type OshaOutcome,
  type OshaPrivacyReason,
} from "@shared/osha-log";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import { useState } from "react";
import { ErrorText } from "../components/error";
import { Osha301Panel } from "../components/osha-301-panel";
import { OshaItaUpload } from "../components/osha-ita-upload";
import { api, orgPath } from "../lib/api";

export interface CaseForm {
  employeeName: string;
  jobTitle: string;
  occurredOn: string;
  projectId: string;
  location: string;
  description: string;
  outcome: OshaOutcome;
  daysAway: string;
  daysRestricted: string;
  caseType: OshaCaseType;
  privacyReason: OshaPrivacyReason | "";
}

export const blankCase: CaseForm = {
  employeeName: "",
  jobTitle: "",
  occurredOn: "",
  projectId: "",
  location: "",
  description: "",
  outcome: "other_recordable",
  daysAway: "0",
  daysRestricted: "0",
  caseType: "injury",
  privacyReason: "",
};

const readDays = (s: string) => {
  const t = s.trim() || "0";
  return /^\d+$/.test(t) ? Number(t) : null;
};

/** The form as the API body, or the first problem to show. */
export function readCaseForm(f: CaseForm): { body: Record<string, unknown> } | { problem: string } {
  if (!f.employeeName.trim())
    return { problem: 'Enter the employee\'s name (the log shows "Privacy case" when it is one).' };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.occurredOn))
    return { problem: "Enter the date of the injury or the onset of the illness." };
  if (!f.description.trim())
    return { problem: "Describe the injury or illness, the part of the body and what caused it." };
  const daysAway = readDays(f.daysAway);
  const daysRestricted = readDays(f.daysRestricted);
  if (daysAway === null || daysRestricted === null) return { problem: "Days are whole numbers." };
  if (daysAway > OSHA_DAY_CAP || daysRestricted > OSHA_DAY_CAP)
    return { problem: `Enter ${OSHA_DAY_CAP} for a longer count: OSHA accepts the cap.` };
  return {
    body: {
      employeeName: f.employeeName.trim(),
      jobTitle: f.jobTitle.trim() || null,
      occurredOn: f.occurredOn,
      projectId: f.projectId || null,
      location: f.location.trim() || null,
      description: f.description.trim(),
      outcome: f.outcome,
      daysAway,
      daysRestricted,
      caseType: f.caseType,
      privacyReason: f.privacyReason || null,
    },
  };
}

export function caseToForm(c: OshaCaseDto): CaseForm {
  return {
    employeeName: c.employeeName,
    jobTitle: c.jobTitle ?? "",
    occurredOn: c.occurredOn,
    projectId: c.projectId ?? "",
    location: c.location ?? "",
    description: c.description,
    outcome: c.outcome,
    daysAway: String(c.daysAway),
    daysRestricted: String(c.daysRestricted),
    caseType: c.caseType,
    privacyReason: c.privacyReason ?? "",
  };
}

function CaseFields(props: { f: CaseForm; set: (f: CaseForm) => void; projects: ProjectDto[] }) {
  const { f, set, projects } = props;
  return (
    <div className="grid gap-3 text-sm sm:grid-cols-2">
      <label className="block">
        <span className="text-xs text-slate-500">Employee's name</span>
        <input
          className="input"
          value={f.employeeName}
          onChange={(e) => set({ ...f, employeeName: e.target.value })}
        />
      </label>
      <label className="block">
        <span className="text-xs text-slate-500">Job title (optional)</span>
        <input
          className="input"
          value={f.jobTitle}
          onChange={(e) => set({ ...f, jobTitle: e.target.value })}
        />
      </label>
      <label className="block">
        <span className="text-xs text-slate-500">Date of injury or onset of illness</span>
        <input
          type="date"
          className="input"
          value={f.occurredOn}
          onChange={(e) => set({ ...f, occurredOn: e.target.value })}
        />
      </label>
      <label className="block">
        <span className="text-xs text-slate-500">Job (optional)</span>
        <select
          className="input"
          value={f.projectId}
          onChange={(e) => set({ ...f, projectId: e.target.value })}
        >
          <option value="">Not on a job</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <label className="block sm:col-span-2">
        <span className="text-xs text-slate-500">Where the event occurred (optional)</span>
        <input
          className="input"
          placeholder="Level 2 corridor"
          value={f.location}
          onChange={(e) => set({ ...f, location: e.target.value })}
        />
      </label>
      <label className="block sm:col-span-2">
        <span className="text-xs text-slate-500">
          Injury or illness, parts of the body affected, and what caused it
        </span>
        <textarea
          className="input"
          rows={2}
          value={f.description}
          onChange={(e) => set({ ...f, description: e.target.value })}
        />
      </label>
      <label className="block">
        <span className="text-xs text-slate-500">Most serious outcome</span>
        <select
          className="input"
          value={f.outcome}
          onChange={(e) => set({ ...f, outcome: e.target.value as OshaOutcome })}
        >
          {OSHA_OUTCOMES.map((o) => (
            <option key={o} value={o}>
              {OSHA_OUTCOME_LABELS[o]}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-xs text-slate-500">Type</span>
        <select
          className="input"
          value={f.caseType}
          onChange={(e) => set({ ...f, caseType: e.target.value as OshaCaseType })}
        >
          {OSHA_CASE_TYPES.map((t) => (
            <option key={t} value={t}>
              {OSHA_CASE_TYPE_LABELS[t]}
            </option>
          ))}
        </select>
      </label>
      <label className="block">
        <span className="text-xs text-slate-500">Days away from work</span>
        <input
          className="input w-24 text-right"
          inputMode="numeric"
          value={f.daysAway}
          onChange={(e) => set({ ...f, daysAway: e.target.value })}
        />
      </label>
      <label className="block">
        <span className="text-xs text-slate-500">Days of job transfer or restriction</span>
        <input
          className="input w-24 text-right"
          inputMode="numeric"
          value={f.daysRestricted}
          onChange={(e) => set({ ...f, daysRestricted: e.target.value })}
        />
      </label>
      <label className="block sm:col-span-2">
        <span className="text-xs text-slate-500">
          Privacy concern case (the log shows "Privacy case" instead of the name)
        </span>
        <select
          className="input"
          value={f.privacyReason}
          onChange={(e) => set({ ...f, privacyReason: e.target.value as OshaPrivacyReason | "" })}
        >
          <option value="">No</option>
          {OSHA_PRIVACY_REASONS.map((r) => (
            <option key={r} value={r}>
              {OSHA_PRIVACY_REASON_LABELS[r]}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}

function SummaryFacts(props: {
  s: OshaYearDto;
  orgId: string;
  companyPhone: string | null;
  save: (body: Record<string, unknown>) => void;
  busy: boolean;
}) {
  const [f, setF] = useState(() => ({
    establishmentName: props.s.establishmentName ?? "",
    establishmentStreet: props.s.establishmentStreet ?? "",
    establishmentCity: props.s.establishmentCity ?? "",
    establishmentState: props.s.establishmentState ?? "",
    establishmentZip: props.s.establishmentZip ?? "",
    naics: props.s.naics ?? "",
    peakEmployees: props.s.peakEmployees?.toString() ?? "",
    averageEmployees: props.s.averageEmployees?.toString() ?? "",
    hoursWorked: props.s.hoursWorked?.toString() ?? "",
    certifiedBy: props.s.certifiedBy ?? "",
    certifiedTitle: props.s.certifiedTitle ?? "",
    certifiedOn: props.s.certifiedOn ?? "",
  }));
  const num = (v: string) => (v.trim() === "" ? null : Number(v.replace(/,/g, "")));
  const field = (k: keyof typeof f, label: string, extra: Record<string, string> = {}) => (
    <label className="block">
      <span className="text-xs text-slate-500">{label}</span>
      <input
        className="input"
        {...extra}
        value={f[k]}
        onChange={(e) => setF({ ...f, [k]: e.target.value })}
      />
    </label>
  );
  return (
    <form
      className="grid gap-3 text-sm sm:grid-cols-3"
      onSubmit={(e) => {
        e.preventDefault();
        props.save({
          establishmentName: f.establishmentName.trim() || null,
          // A line saved before the address had parts stays until the parts are typed.
          establishmentAddress: props.s.establishmentStreet ? null : props.s.establishmentAddress,
          establishmentStreet: f.establishmentStreet.trim() || null,
          establishmentCity: f.establishmentCity.trim() || null,
          establishmentState: f.establishmentState.trim().toUpperCase() || null,
          establishmentZip: f.establishmentZip.trim() || null,
          naics: f.naics.trim() || null,
          peakEmployees: num(f.peakEmployees),
          averageEmployees: num(f.averageEmployees),
          hoursWorked: num(f.hoursWorked),
          certifiedBy: f.certifiedBy.trim() || null,
          certifiedTitle: f.certifiedTitle.trim() || null,
          certifiedOn: f.certifiedOn || null,
        });
      }}
    >
      {field("establishmentName", "Establishment name")}
      {field("establishmentStreet", "Street address (not a PO box)")}
      {field("establishmentCity", "City")}
      <div className="grid grid-cols-2 gap-3">
        {field("establishmentState", "State (two letters)", { maxLength: "2" })}
        {field("establishmentZip", "ZIP code", { inputMode: "numeric" })}
      </div>
      {props.s.establishmentAddress && !props.s.establishmentStreet && (
        <p className="text-xs text-slate-500 sm:col-span-3">
          Saved address: {props.s.establishmentAddress}. Type it in the parts above for OSHA's file
          upload.
        </p>
      )}
      {field("naics", "NAICS code (e.g. 238220)", { inputMode: "numeric" })}
      {field("peakEmployees", "Most employees at any one time", { inputMode: "numeric" })}
      {field("averageEmployees", "Annual average number of employees", { inputMode: "numeric" })}
      {field("hoursWorked", "Total hours worked by all employees", { inputMode: "numeric" })}
      {field("certifiedBy", "Certified by (company executive)")}
      {field("certifiedTitle", "Title")}
      {field("certifiedOn", "Date certified", { type: "date" })}
      <p className="text-xs text-slate-600 sm:col-span-3">
        {props.companyPhone
          ? `The 300A prints ${props.companyPhone} as the executive's phone, from `
          : "The 300A's phone line stays blank until a phone is saved in "}
        <Link to="/orgs/$orgId/team" params={{ orgId: props.orgId }} className="underline">
          Company details
        </Link>
        .
      </p>
      <div className="sm:col-span-3">
        <button type="submit" className="btn" disabled={props.busy}>
          Save the year's facts
        </button>
      </div>
    </form>
  );
}

export function OshaLogPage() {
  const { orgId } = useParams({ from: "/orgs/$orgId/osha-log" });
  const qc = useQueryClient();
  const base = orgPath(orgId, "/osha-log");
  const [year, setYear] = useState(() => new Date().getFullYear());
  const q = useQuery({
    queryKey: ["osha-log", orgId, year],
    queryFn: () => api<OshaLogDto>(`${base}?year=${year}`),
  });
  const projects = useQuery({
    queryKey: ["projects", orgId],
    queryFn: () => api<{ items: ProjectDto[] }>(orgPath(orgId, "/projects")),
  });
  const [f, setF] = useState<CaseForm>(blankCase);
  const [editing, setEditing] = useState<{ id: string; f: CaseForm } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [reportFor, setReportFor] = useState<string | null>(null);
  const reload = () => qc.invalidateQueries({ queryKey: ["osha-log", orgId] });

  const add = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<OshaCaseDto>(`${base}/cases`, { method: "POST", body }),
    onSuccess: async () => {
      setF(blankCase);
      await reload();
    },
  });
  const save = useMutation({
    mutationFn: (v: { id: string; body: Record<string, unknown> }) =>
      api(`${base}/cases/${v.id}`, { method: "PATCH", body: v.body }),
    onSuccess: async () => {
      setEditing(null);
      await reload();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`${base}/cases/${id}`, { method: "DELETE" }),
    onSuccess: reload,
  });
  const saveYear = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api(`${base}/years/${year}`, { method: "PUT", body }),
    onSuccess: reload,
  });

  if (q.error) return <ErrorText error={q.error} />;
  if (!q.data) return <p className="text-sm text-slate-500">Loading…</p>;
  const d = q.data;
  const s = d.summary;
  const jobs = projects.data?.items ?? [];

  return (
    <div className="space-y-4">
      <div>
        <Link to="/orgs/$orgId" params={{ orgId }} className="text-sm text-slate-600 underline">
          ← Projects
        </Link>
        <h1 className="text-2xl font-semibold">OSHA 300 log</h1>
        <p className="text-sm text-slate-600">
          Work-related injuries and illnesses for {d.companyName}, every job on one log (OSHA lets
          job sites that last under a year share one). Enter a recordable case within seven calendar
          days of learning of it. Whether a case is recordable is your call under 29 CFR 1904.4 to
          1904.7; PayApps keeps what you enter, totals it and does not file anything with OSHA.
        </p>
        <p className="mt-1 text-sm text-slate-600">
          A death must be reported to OSHA within 8 hours, and an in-patient hospitalization,
          amputation or loss of an eye within 24 hours (§ 1904.39), whether or not you keep this
          log.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3 text-sm">
        <label className="flex items-center gap-2">
          <span>Year</span>
          <select
            className="input w-28"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
          >
            {[...new Set([...d.years, new Date().getFullYear(), new Date().getFullYear() - 1])]
              .sort((a, b) => b - a)
              .map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
          </select>
        </label>
        <a className="underline" href={`${base}/${year}.csv`}>
          Download the {year} log (CSV)
        </a>
        <a className="underline" href={`${base}/${year}-300a.pdf`}>
          Print the {year} 300A summary (PDF)
        </a>
      </div>

      <section className="card space-y-2">
        <h2 className="font-semibold">Who keeps and who files</h2>
        <ul className="list-disc pl-5 text-sm text-slate-700">
          {d.coverage.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="text-sm text-slate-600">
          Post the {year} summary (300A) by {d.dates.postBy} and keep it up until{" "}
          {d.dates.postUntil}
          {d.coverage.file300A
            ? `; file it on OSHA's Injury Tracking Application by ${d.dates.submitBy}`
            : ""}
          . Keep the log, the privacy case list and the summary through {d.dates.keepUntil}.
        </p>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">Add a case</h2>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            const r = readCaseForm(f);
            if ("problem" in r) return setProblem(r.problem);
            setProblem(null);
            add.mutate(r.body);
          }}
        >
          <CaseFields f={f} set={setF} projects={jobs} />
          {problem && <p className="text-sm text-red-700">{problem}</p>}
          {add.error && <ErrorText error={add.error} />}
          <button type="submit" className="btn" disabled={add.isPending}>
            Add to the log
          </button>
        </form>
      </section>

      <section className="card space-y-2">
        <h2 className="font-semibold">
          {year} log: {s.cases} {s.cases === 1 ? "case" : "cases"}
        </h2>
        {d.cases.length === 0 ? (
          <p className="text-sm text-slate-500">No cases entered for {year}.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="py-1 pr-2">Case</th>
                  <th className="pr-2">Name on the log</th>
                  <th className="pr-2">Date</th>
                  <th className="pr-2">Where</th>
                  <th className="pr-2">Description</th>
                  <th className="pr-2">Outcome</th>
                  <th className="pr-2 text-right">Away</th>
                  <th className="pr-2 text-right">Restricted</th>
                  <th className="pr-2">Type</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {d.cases.map((c) =>
                  editing?.id === c.id ? (
                    <tr key={c.id}>
                      <td colSpan={10} className="py-2">
                        <form
                          className="space-y-3"
                          onSubmit={(e) => {
                            e.preventDefault();
                            const r = readCaseForm(editing.f);
                            if ("problem" in r) return setProblem(r.problem);
                            setProblem(null);
                            save.mutate({ id: c.id, body: r.body });
                          }}
                        >
                          <CaseFields
                            f={editing.f}
                            set={(nf) => setEditing({ id: c.id, f: nf })}
                            projects={jobs}
                          />
                          {save.error && <ErrorText error={save.error} />}
                          <div className="flex gap-2">
                            <button type="submit" className="btn" disabled={save.isPending}>
                              Save
                            </button>
                            <button
                              type="button"
                              className="btn-secondary"
                              onClick={() => setEditing(null)}
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      </td>
                    </tr>
                  ) : (
                    <tr key={c.id} className="border-t align-top">
                      <td className="py-1 pr-2">{c.caseNumber}</td>
                      <td className="pr-2">
                        {c.logName}
                        {c.privacyReason && (
                          <span className="block text-xs text-slate-500">
                            ({c.employeeName}, kept off the log)
                          </span>
                        )}
                      </td>
                      <td className="pr-2 whitespace-nowrap">{c.occurredOn}</td>
                      <td className="pr-2">
                        {[c.projectName, c.location].filter(Boolean).join(", ")}
                      </td>
                      <td className="pr-2">{c.description}</td>
                      <td className="pr-2">{OSHA_OUTCOME_LABELS[c.outcome]}</td>
                      <td className="pr-2 text-right">{c.daysAway}</td>
                      <td className="pr-2 text-right">{c.daysRestricted}</td>
                      <td className="pr-2">{OSHA_CASE_TYPE_LABELS[c.caseType]}</td>
                      <td className="whitespace-nowrap">
                        <button
                          type="button"
                          className="underline"
                          onClick={() => setEditing({ id: c.id, f: caseToForm(c) })}
                        >
                          Edit
                        </button>{" "}
                        <button
                          type="button"
                          className="underline"
                          onClick={() => setReportFor(reportFor === c.id ? null : c.id)}
                        >
                          301 report
                        </button>{" "}
                        <button
                          type="button"
                          className="underline text-red-700"
                          onClick={() => {
                            if (
                              window.confirm(
                                `Delete case ${c.caseNumber}? Delete only a case entered by mistake; a case that changes is edited.`,
                              )
                            )
                              remove.mutate(c.id);
                          }}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {reportFor && d.cases.some((c) => c.id === reportFor) && (
        <Osha301Panel
          key={reportFor}
          base={base}
          caseId={reportFor}
          onClose={() => setReportFor(null)}
        />
      )}

      <section className="card space-y-3">
        <h2 className="font-semibold">{year} summary (300A totals)</h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-4">
          <dt className="text-slate-500">Deaths</dt>
          <dd>{s.deaths}</dd>
          <dt className="text-slate-500">Cases with days away</dt>
          <dd>{s.daysAwayCases}</dd>
          <dt className="text-slate-500">Job transfer or restriction</dt>
          <dd>{s.transferCases}</dd>
          <dt className="text-slate-500">Other recordable cases</dt>
          <dd>{s.otherCases}</dd>
          <dt className="text-slate-500">Days away from work</dt>
          <dd>{s.daysAway}</dd>
          <dt className="text-slate-500">Days of transfer or restriction</dt>
          <dd>{s.daysRestricted}</dd>
          {OSHA_CASE_TYPES.map((t) => (
            <div key={t} className="contents">
              <dt className="text-slate-500">{OSHA_CASE_TYPE_LABELS[t]}</dt>
              <dd>{s.byType[t]}</dd>
            </div>
          ))}
        </dl>
        {d.missing.length > 0 && (
          <p className="text-sm text-amber-800">
            Before it is certified and posted, the summary needs {d.missing.join(", ")}.
          </p>
        )}
        <SummaryFacts
          key={`${year}-${d.settings.certifiedOn ?? ""}`}
          s={d.settings}
          orgId={orgId}
          companyPhone={d.companyPhone}
          save={(b) => saveYear.mutate(b)}
          busy={saveYear.isPending}
        />
        {saveYear.error && <ErrorText error={saveYear.error} />}
        <OshaItaUpload
          settings={d.settings}
          summary={s}
          companyName={d.companyName}
          mustFile={d.coverage.file300A}
          submitBy={d.dates.submitBy}
        />
        <p className="text-xs text-slate-500">
          These are the totals and facts OSHA's Form 300A asks for. Copy them onto the 300A (or
          upload the file above to OSHA's Injury Tracking Application) and have a company executive
          sign it. Not legal advice: check part 1904 or your state plan's rules for your company.
        </p>
      </section>
    </div>
  );
}
