import type { ImplementationStatus, MetExceptionKind, PartialCreditKey } from "@shared/controls";
import {
  EXCEPTION_REFUSED_REASON,
  exceptionAllowed,
  IMPLEMENTATION_STATUSES,
  MET_EXCEPTION_KINDS,
  MET_EXCEPTION_LABEL,
  type Objective,
  objectiveEvidence,
  PARTIAL_CREDIT_RULES,
} from "@shared/controls";
import type { ObjectiveResult } from "@shared/enums";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { api } from "../lib/api";
import type {
  ControlRecord,
  ControlView,
  Evidence,
  KeptArtifact,
  Member,
  OrgInfo,
  PoamItem,
  ScoreResponse,
} from "../lib/types";
import { Badge, btnCls, btnGhostCls, Card, ErrorText, Field, inputCls, STATUS_LABEL } from "../ui";
import { ControlImport } from "./ControlImport";
import { KeptArtifactsPanel } from "./KeptArtifacts";

/** "Carried by Microsoft 365 GCC High; shared with your MSP", or "" when no provider carries it. */
function providerLine(providers: ControlView["providers"]): string {
  const names = (r: "provider" | "shared") =>
    (providers ?? [])
      .filter((p) => p.responsibility === r)
      .map((p) => p.name)
      .join(", ");
  const parts: string[] = [];
  if (names("provider")) parts.push(`Carried by ${names("provider")}`);
  if (names("shared")) parts.push(`${parts.length ? "shared" : "Shared"} with ${names("shared")}`);
  return parts.join("; ");
}

/** Status filter value: implemented with no file or kept artifact (the dashboard's evidence check). */
const NO_EVIDENCE = "no_evidence";
/** Status filter value: an objective marked met with no file tagged to it or to the whole requirement. */
const NO_OBJECTIVE_EVIDENCE = "no_objective_evidence";
type ControlsFilter =
  | ImplementationStatus
  | "all"
  | typeof NO_EVIDENCE
  | typeof NO_OBJECTIVE_EVIDENCE;

export function ControlsView({
  orgId,
  info,
  onUpgrade,
}: {
  orgId: string;
  info: OrgInfo;
  onUpgrade: () => void;
}) {
  const [level, setLevel] = useState<1 | 2>(info.profile.targetLevel === 1 ? 1 : 2);
  const [filter, setFilter] = useState<ControlsFilter>("all");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const list = useQuery({
    queryKey: ["controls", orgId, level],
    queryFn: () => api<{ items: ControlView[] }>(`/api/orgs/${orgId}/controls?level=${level}`),
  });
  // The same query the dashboard reads; it carries the evidence coverage check.
  const score = useQuery({
    queryKey: ["score", orgId, level],
    queryFn: () => api<ScoreResponse>(`/api/orgs/${orgId}/score?level=${level}`),
    enabled: filter === NO_EVIDENCE || filter === NO_OBJECTIVE_EVIDENCE,
  });
  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const coverage = score.data?.evidenceCoverage;
    const missing = new Set(
      (filter === NO_OBJECTIVE_EVIDENCE
        ? (coverage?.objectivesWithoutEvidence ?? [])
        : (coverage?.withoutEvidence ?? [])
      ).map((m) => m.id),
    );
    return (list.data?.items ?? []).filter((c) => {
      const status = c.record?.status ?? "not_assessed";
      if (filter === NO_EVIDENCE || filter === NO_OBJECTIVE_EVIDENCE) {
        if (!missing.has(c.id)) return false;
      } else if (filter !== "all" && status !== filter) return false;
      return (
        !needle || c.id.toLowerCase().includes(needle) || c.text.toLowerCase().includes(needle)
      );
    });
  }, [list.data, score.data, filter, q]);
  // On a plan without Level 2 (the free Level 1 plan, or a lapsed subscription) Level 2 is read only:
  // the requirements, objectives and anything already recorded stay visible, the forms do not show.
  const readOnlyLevel2 = level === 2 && !info.plan.level2;
  return (
    <div className="space-y-4">
      {readOnlyLevel2 && <Level2ReadOnly info={info} onUpgrade={onUpgrade} />}
      {importing && (
        <ControlImport
          orgId={orgId}
          level={level}
          canApply={!readOnlyLevel2}
          onClose={() => setImporting(false)}
        />
      )}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card
          title={`Level ${level} requirements`}
          actions={
            <div className="flex items-center gap-2">
              <a
                className={btnGhostCls}
                href={`/api/orgs/${orgId}/evidence/artifact-list.csv`}
                title="Every evidence file's name, SHA-256 hash and algorithm (uploads and files kept on your systems): the list a C3PAO uploads to eMASS (32 CFR 170.17(c)(4)), with how long to keep each file"
              >
                Artifact hashes (CSV)
              </a>
              <a
                className={btnGhostCls}
                href={`/api/orgs/${orgId}/evidence/artifact-list.sha256`}
                title="The same hashes for sha256sum -c, to check the copies you keep on your own drive"
              >
                .sha256
              </a>
              {info.role !== "viewer" && !importing && (
                <button type="button" className={btnGhostCls} onClick={() => setImporting(true)}>
                  Import spreadsheet
                </button>
              )}
              <select
                className="rounded border border-stone-300 px-2 py-1 text-sm"
                value={level}
                onChange={(e) => {
                  setLevel(Number(e.target.value) as 1 | 2);
                  setSelected(null);
                }}
                aria-label="Level"
              >
                <option value={1}>Level 1</option>
                <option value={2}>Level 2</option>
              </select>
            </div>
          }
        >
          <div className="mb-3 flex gap-2">
            <input
              className={inputCls}
              placeholder="Search id or text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              aria-label="Search"
            />
            <select
              className="rounded border border-stone-300 px-2 text-sm"
              value={filter}
              onChange={(e) => setFilter(e.target.value as ControlsFilter)}
              aria-label="Status filter"
            >
              <option value="all">All</option>
              {IMPLEMENTATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
              <option value={NO_EVIDENCE}>Implemented, no evidence</option>
              <option value={NO_OBJECTIVE_EVIDENCE}>Objective met, no evidence</option>
            </select>
          </div>
          <ErrorText error={list.error} />
          <ul className="max-h-[70vh] divide-y divide-stone-100 overflow-y-auto">
            {items.map((c) => (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setSelected(c.id)}
                  className={`w-full px-2 py-2 text-left hover:bg-stone-50 ${selected === c.id ? "bg-brand-50" : ""}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-stone-700">
                      {c.id}
                      {c.weight !== null ? ` · ${c.weight} pt` : ""}
                    </span>
                    <Badge status={c.record?.status ?? "not_assessed"} />
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-stone-800">{c.text}</p>
                  {c.record?.draftStatement && (
                    <p className="mt-1 text-xs text-amber-700">AI draft awaiting review</p>
                  )}
                  {providerLine(c.providers) && (
                    <p className="mt-1 text-xs text-stone-600">{providerLine(c.providers)}</p>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </Card>
        {selected ? (
          <ControlDetail
            key={selected}
            orgId={orgId}
            controlId={selected}
            canEdit={info.role !== "viewer" && !readOnlyLevel2}
          />
        ) : (
          <Card>
            <p className="text-sm text-stone-600">Select a requirement.</p>
          </Card>
        )}
      </div>
    </div>
  );
}

function Level2ReadOnly({ info, onUpgrade }: { info: OrgInfo; onUpgrade: () => void }) {
  const isAdmin = info.role === "owner" || info.role === "admin";
  return (
    <div
      role="note"
      className="flex flex-wrap items-center justify-between gap-3 rounded border border-brand-100 bg-brand-50 p-3 text-sm text-stone-800"
    >
      <p>
        <strong>Level 2 is read only on the {info.plan.name} plan.</strong> You can read all 110
        requirements and their 320 assessment objectives, and anything already recorded stays
        readable. Recording status, notes, drafts and evidence for Level 2 needs the Level 2 plan.
      </p>
      {isAdmin ? (
        <button type="button" className={btnCls} onClick={onUpgrade}>
          See Level 2 plans
        </button>
      ) : (
        <span className="text-xs text-stone-600">
          Ask an admin of this organization to upgrade.
        </span>
      )}
    </div>
  );
}

type Detail = ControlView & { evidence: Evidence[]; kept?: KeptArtifact[]; poam: PoamItem[] };

function ControlDetail({
  orgId,
  controlId,
  canEdit,
}: {
  orgId: string;
  controlId: string;
  canEdit: boolean;
}) {
  const qc = useQueryClient();
  const path = `/api/orgs/${orgId}/controls/${controlId}`;
  const detail = useQuery({
    queryKey: ["control", orgId, controlId],
    queryFn: () => api<Detail>(path),
  });
  const members = useQuery({
    queryKey: ["members", orgId],
    queryFn: () => api<{ items: Member[] }>(`/api/orgs/${orgId}/members`),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["control", orgId, controlId] });
    qc.invalidateQueries({ queryKey: ["controls", orgId] });
    qc.invalidateQueries({ queryKey: ["score", orgId] });
  };
  const save = useMutation({
    mutationFn: (patch: Record<string, unknown>) =>
      api<ControlRecord>(path, { method: "PATCH", json: patch }),
    onSuccess: refresh,
  });
  const draft = useMutation({
    mutationFn: () => api<ControlRecord>(`${path}/draft`, { method: "POST" }),
    onSuccess: refresh,
  });
  const accept = useMutation({
    mutationFn: (statement: string) =>
      api<ControlRecord>(`${path}/draft/accept`, { method: "POST", json: { statement } }),
    onSuccess: refresh,
  });
  const rec = detail.data?.record;
  const [notes, setNotes] = useState("");
  const [statement, setStatement] = useState("");
  const [draftText, setDraftText] = useState("");
  const [exceptionDetail, setExceptionDetail] = useState("");
  useEffect(() => {
    setNotes(rec?.notes ?? "");
    setStatement(rec?.statement ?? "");
    setDraftText(rec?.draftStatement ?? "");
    setExceptionDetail(rec?.metExceptionDetail ?? "");
  }, [rec?.notes, rec?.statement, rec?.draftStatement, rec?.metExceptionDetail]);

  if (detail.isLoading)
    return (
      <Card>
        <p className="text-sm">Loading…</p>
      </Card>
    );
  if (!detail.data)
    return (
      <Card>
        <ErrorText error={detail.error} />
      </Card>
    );
  const c = detail.data;
  const status = rec?.status ?? "not_assessed";
  const partialRules = PARTIAL_CREDIT_RULES.filter(
    (r) => c.level === 2 && c.nistIds.includes(r.nistId),
  );
  const results = rec?.objectiveResults ?? {};
  // A kept artifact (hash only, never tagged) backs the whole requirement, as on the dashboard.
  const backing = objectiveEvidence(c.objectives, results, [
    ...c.evidence,
    ...(c.kept ?? []).map((k) => ({ id: k.id })),
  ]);
  const backingById = new Map(backing.rows.map((r) => [r.objectiveId, r]));

  return (
    <div className="space-y-4">
      <Card title={c.id}>
        <p className="text-xs text-stone-500">
          {c.familyName} · {c.ref}
          {c.weight !== null ? ` · DoD point value ${c.weight || "none (SSP)"}` : ""}
        </p>
        <p className="mt-2 text-sm text-stone-900">{c.text}</p>
        {providerLine(c.providers) && (
          <p className="mt-2 rounded border border-stone-200 bg-stone-50 p-2 text-xs text-stone-700">
            <strong>External service providers:</strong> {providerLine(c.providers)}, as marked from
            their customer responsibility matrices on the Providers tab. The SSP prints this line on
            the requirement; an assessor still checks your part of it.
          </p>
        )}
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Status">
            <select
              className={inputCls}
              disabled={!canEdit}
              value={status}
              onChange={(e) => save.mutate({ status: e.target.value })}
            >
              {IMPLEMENTATION_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Owner">
            <select
              className={inputCls}
              disabled={!canEdit}
              value={rec?.ownerUserId ?? ""}
              onChange={(e) => save.mutate({ ownerUserId: e.target.value || null })}
            >
              <option value="">Unassigned</option>
              {members.data?.items.map((m) => (
                <option key={m.userId} value={m.userId}>
                  {m.name}
                </option>
              ))}
            </select>
          </Field>
          {status === "partially_implemented" && partialRules.length > 0 && (
            <Field
              label="Partial credit (DoD Assessment Methodology)"
              hint="Only this case scores 3 instead of 5."
            >
              <select
                className={inputCls}
                disabled={!canEdit}
                value={rec?.partialCredit ?? ""}
                onChange={(e) =>
                  save.mutate({
                    partialCredit: (e.target.value || null) as PartialCreditKey | null,
                  })
                }
              >
                <option value="">None (full deduction)</option>
                {partialRules.map((r) => (
                  <option key={r.key} value={r.key}>
                    {r.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          {status === "implemented" && c.level === 2 && exceptionAllowed(c.nistIds) && (
            <Field
              label="Exception (32 CFR 170.24(b)(1))"
              hint="Only for an objective you cannot meet: it then counts as met if you describe it below."
            >
              <select
                className={inputCls}
                disabled={!canEdit}
                value={rec?.metException ?? ""}
                onChange={(e) =>
                  save.mutate({
                    metException: (e.target.value || null) as MetExceptionKind | null,
                  })
                }
              >
                <option value="">None</option>
                {MET_EXCEPTION_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {MET_EXCEPTION_LABEL[k]}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        {status === "implemented" && c.level === 2 && !exceptionAllowed(c.nistIds) && (
          <p className="mt-3 text-sm text-stone-600">
            No exception option here: {EXCEPTION_REFUSED_REASON}.
          </p>
        )}
        {status === "implemented" &&
          c.level === 2 &&
          exceptionAllowed(c.nistIds) &&
          rec?.metException && (
            <div className="mt-3">
              <Field
                label={
                  rec.metException === "enduring_exception"
                    ? "The exception and its mitigations (printed in the SSP)"
                    : "The operational plan of action: deficiency reviews, milestones, progress (printed in the SSP)"
                }
                hint={
                  exceptionDetail.trim()
                    ? undefined
                    : "Blank: the exception does not count, and a not-met objective still scores this requirement as not met."
                }
              >
                <textarea
                  className={inputCls}
                  rows={3}
                  disabled={!canEdit}
                  value={exceptionDetail}
                  onChange={(e) => setExceptionDetail(e.target.value)}
                  onBlur={() =>
                    exceptionDetail !== (rec?.metExceptionDetail ?? "") &&
                    save.mutate({ metExceptionDetail: exceptionDetail })
                  }
                />
              </Field>
            </div>
          )}
        <ErrorText error={save.error} />
      </Card>

      <Card title={`Assessment objectives (${c.objectives.length})`}>
        {backing.metWithoutEvidence.length > 0 && (
          <p className="mb-2 rounded border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900">
            Marked met with no evidence: {backing.metWithoutEvidence.join(", ")}. An assessor asks
            for the artifact behind each objective; upload or link one below and tag it, or tag an
            existing file.
          </p>
        )}
        <ul className="space-y-2">
          {c.objectives.map((o) => (
            <li key={o.id} className="flex items-start justify-between gap-3 text-sm">
              <span>
                <span className="font-mono text-xs text-stone-500">{o.id}</span> Determine if{" "}
                {o.text}
                <ObjectiveBacking
                  row={backingById.get(o.id)}
                  titles={new Map(c.evidence.map((e) => [e.id, e.title]))}
                />
              </span>
              <select
                className="rounded border border-stone-300 px-1 py-0.5 text-xs"
                disabled={!canEdit}
                aria-label={`Result for ${o.id}`}
                value={results[o.id] ?? ""}
                onChange={(e) =>
                  save.mutate({
                    // "—" clears the result back to unanswered.
                    objectiveResults: {
                      [o.id]: (e.target.value || null) as ObjectiveResult | null,
                    },
                  })
                }
              >
                <option value="">—</option>
                <option value="met">Met</option>
                <option value="not_met">Not met</option>
                <option value="not_applicable">N/A</option>
              </select>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Implementation">
        <div className="space-y-3">
          <Field label="Your notes (what you actually do; the AI drafts only from these and your system profile)">
            <textarea
              className={inputCls}
              rows={3}
              disabled={!canEdit}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => notes !== (rec?.notes ?? "") && save.mutate({ notes })}
            />
          </Field>
          <Field label="Implementation statement (goes in the SSP)">
            <textarea
              className={inputCls}
              rows={5}
              disabled={!canEdit}
              value={statement}
              onChange={(e) => setStatement(e.target.value)}
              onBlur={() => statement !== (rec?.statement ?? "") && save.mutate({ statement })}
            />
          </Field>
          {canEdit && (
            <button
              type="button"
              className={btnGhostCls}
              disabled={draft.isPending}
              onClick={() => draft.mutate()}
            >
              {draft.isPending ? "Drafting…" : "Draft with AI"}
            </button>
          )}
          <ErrorText error={draft.error ?? accept.error} />
          {rec?.draftStatement !== null && rec?.draftStatement !== undefined && (
            <div className="rounded border border-amber-300 bg-amber-50 p-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-amber-800">
                AI draft — not reviewed. Edit, then accept. Replace every [CONFIRM: …] with facts.
              </p>
              <textarea
                className={inputCls}
                rows={6}
                disabled={!canEdit}
                value={draftText}
                onChange={(e) => setDraftText(e.target.value)}
              />
              {(rec.draftQuestions?.length ?? 0) > 0 && (
                <ul className="mt-2 list-disc pl-4 text-sm text-amber-900">
                  {rec.draftQuestions?.map((q) => (
                    <li key={q}>{q}</li>
                  ))}
                </ul>
              )}
              {canEdit && (
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    className={btnCls}
                    disabled={accept.isPending || draftText.includes("[CONFIRM:")}
                    onClick={() => accept.mutate(draftText)}
                  >
                    Accept as statement
                  </button>
                  <button
                    type="button"
                    className={btnGhostCls}
                    onClick={() => save.mutate({ draftStatement: null })}
                  >
                    Discard draft
                  </button>
                </div>
              )}
              {draftText.includes("[CONFIRM:") && (
                <p className="mt-1 text-xs text-amber-800">
                  Resolve the [CONFIRM: …] placeholders before accepting.
                </p>
              )}
            </div>
          )}
        </div>
      </Card>

      <EvidencePanel
        orgId={orgId}
        controlId={controlId}
        items={c.evidence}
        objectives={c.objectives}
        canEdit={canEdit}
        onChange={refresh}
      />
      <KeptArtifactsPanel
        orgId={orgId}
        controlId={controlId}
        items={c.kept ?? []}
        canEdit={canEdit}
        onChange={refresh}
      />
    </div>
  );
}

/** Under an objective: the files tagged to it, else how many whole-requirement files back it. */
function ObjectiveBacking({
  row,
  titles,
}: {
  row: ReturnType<typeof objectiveEvidence>["rows"][number] | undefined;
  titles: ReadonlyMap<string, string>;
}) {
  if (!row) return null;
  if (row.metWithoutEvidence)
    return <span className="block text-xs text-amber-800">Met, no evidence on record</span>;
  if (row.taggedFileIds.length > 0)
    return (
      <span className="block text-xs text-stone-500">
        Evidence: {row.taggedFileIds.map((id) => titles.get(id) ?? id).join("; ")}
      </span>
    );
  if (row.wholeRequirementFileIds.length > 0)
    return (
      <span className="block text-xs text-stone-500">
        Backed by {row.wholeRequirementFileIds.length} file
        {row.wholeRequirementFileIds.length === 1 ? "" : "s"} for the whole requirement
      </span>
    );
  return null;
}

/** Which of the requirement's objectives one file backs; none ticked means all of them. */
function ObjectiveTags({
  orgId,
  controlId,
  file,
  objectives,
  canEdit,
  onChange,
}: {
  orgId: string;
  controlId: string;
  file: Evidence;
  objectives: Objective[];
  canEdit: boolean;
  onChange: () => void;
}) {
  const tagged = file.objectiveIds ?? [];
  const save = useMutation({
    mutationFn: (objectiveIds: string[]) =>
      api(`/api/orgs/${orgId}/controls/${controlId}/evidence/${file.id}/objectives`, {
        method: "PUT",
        json: { objectiveIds },
      }),
    onSuccess: onChange,
  });
  if (objectives.length < 2) return null;
  const summary = tagged.length ? tagged.join(", ") : "all objectives";
  if (!canEdit) return <span className="block text-xs text-stone-500">Backs {summary}</span>;
  return (
    <details className="text-xs text-stone-600">
      <summary className="cursor-pointer">Backs {summary}</summary>
      <fieldset className="mt-1 flex flex-wrap gap-x-3 gap-y-1" disabled={save.isPending}>
        <legend className="sr-only">Objectives {file.title} backs</legend>
        {objectives.map((o) => (
          <label key={o.id} className="flex items-center gap-1 font-mono">
            <input
              type="checkbox"
              checked={tagged.includes(o.id)}
              onChange={(e) =>
                save.mutate(
                  e.target.checked ? [...tagged, o.id] : tagged.filter((id) => id !== o.id),
                )
              }
            />
            {o.id}
          </label>
        ))}
      </fieldset>
      <ErrorText error={save.error} />
    </details>
  );
}

function EvidencePanel({
  orgId,
  controlId,
  items,
  objectives,
  canEdit,
  onChange,
}: {
  orgId: string;
  controlId: string;
  items: Evidence[];
  objectives: Objective[];
  canEdit: boolean;
  onChange: () => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [noCui, setNoCui] = useState(false);
  const qc = useQueryClient();
  const upload = useMutation({
    mutationFn: () => {
      const fd = new FormData();
      if (file) fd.set("file", file);
      fd.set("title", title);
      fd.set("controlId", controlId);
      fd.set("noCui", String(noCui));
      return api<Evidence>(`/api/orgs/${orgId}/evidence`, { method: "POST", body: fd });
    },
    onSuccess: () => {
      setFile(null);
      setTitle("");
      setNoCui(false);
      qc.invalidateQueries({ queryKey: ["evidence", orgId] });
      onChange();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/orgs/${orgId}/evidence/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["evidence", orgId] });
      onChange();
    },
  });
  // One file, several requirements: the policy behind 3.1.1 is often the evidence for 3.1.2 too.
  const files = useQuery({
    queryKey: ["evidence", orgId, "all"],
    queryFn: () => api<{ items: Evidence[] }>(`/api/orgs/${orgId}/evidence`),
    enabled: canEdit,
  });
  const [pick, setPick] = useState("");
  const link = useMutation({
    mutationFn: (evidenceId: string) =>
      api(`/api/orgs/${orgId}/controls/${controlId}/evidence-links`, {
        method: "POST",
        json: { evidenceId },
      }),
    onSuccess: () => {
      setPick("");
      onChange();
    },
  });
  const unlink = useMutation({
    mutationFn: (linkId: string) =>
      api(`/api/orgs/${orgId}/evidence-links/${linkId}`, { method: "DELETE" }),
    onSuccess: onChange,
  });
  const shown = new Set(items.map((e) => e.id));
  const linkable = (files.data?.items ?? []).filter((f) => !shown.has(f.id));
  return (
    <Card title={`Evidence (${items.length})`}>
      <ul className="mb-3 divide-y divide-stone-100 text-sm">
        {items.map((e) => (
          <li key={e.id} className="flex items-center justify-between gap-2 py-1.5">
            <span className="min-w-0">
              <a
                className="text-brand-600 underline"
                href={`/api/orgs/${orgId}/evidence/${e.id}/download`}
              >
                {e.title}
              </a>
              <ObjectiveTags
                orgId={orgId}
                controlId={controlId}
                file={e}
                objectives={objectives}
                canEdit={canEdit}
                onChange={onChange}
              />
            </span>
            <span className="text-xs text-stone-500">
              {e.linkId ? `linked from ${e.controlId ?? "the evidence list"} · ` : ""}
              {(e.sizeBytes / 1024).toFixed(0)} KB · sha256 {e.sha256.slice(0, 10)}…
            </span>
            {canEdit && e.linkId && (
              <button
                type="button"
                className="text-xs text-stone-700 underline"
                title="Removes the link only; the file stays where it was uploaded"
                onClick={() => e.linkId && unlink.mutate(e.linkId)}
              >
                Unlink
              </button>
            )}
            {canEdit && !e.linkId && (
              <button
                type="button"
                className="text-xs text-red-700 underline"
                title="Deletes the file from every requirement and clause it serves"
                onClick={() => remove.mutate(e.id)}
              >
                Delete
              </button>
            )}
          </li>
        ))}
      </ul>
      <ErrorText error={unlink.error ?? remove.error} />
      {canEdit && linkable.length > 0 && (
        <div className="mb-3 space-y-2 border-b border-stone-100 pb-3">
          <Field label="Link a file you already uploaded">
            <div className="flex flex-wrap gap-2">
              <select
                className={`${inputCls} min-w-0 flex-1`}
                value={pick}
                onChange={(e) => setPick(e.target.value)}
                aria-label="File to link"
              >
                <option value="">Choose a file…</option>
                {linkable.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.title}
                    {f.controlId ? ` (${f.controlId})` : ""}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={btnGhostCls}
                disabled={!pick || link.isPending}
                onClick={() => link.mutate(pick)}
              >
                Link
              </button>
            </div>
          </Field>
          <ErrorText error={link.error} />
        </div>
      )}
      {canEdit && (
        <form
          className="space-y-2"
          onSubmit={(e) => {
            e.preventDefault();
            upload.mutate();
          }}
        >
          <input
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.txt,.csv,.docx,.xlsx"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
            aria-label="Evidence file"
          />
          <input
            className={inputCls}
            placeholder="Title (e.g. Access control policy v2)"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            aria-label="Title"
          />
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={noCui}
              onChange={(e) => setNoCui(e.target.checked)}
              className="mt-1"
            />
            <span>
              This file contains no Controlled Unclassified Information (CUI). This workspace is not
              a CUI enclave: upload policies, procedures and redacted screenshots, not CUI itself.
            </span>
          </label>
          <ErrorText error={upload.error} />
          <button type="submit" className={btnCls} disabled={!file || !noCui || upload.isPending}>
            Upload
          </button>
        </form>
      )}
    </Card>
  );
}
