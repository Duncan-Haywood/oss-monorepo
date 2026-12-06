// The risk and opportunity register on the Reviews tab (ISO 9001 6.1; NIST SP 800-171 3.11.1 on a
// Level 2 workspace): each risk or opportunity with its score and band, a 5 x 5 grid of the open
// risks, and the first thing still to do, worked out on the server (@shared/risk-register).
// Recording needs the Level 2 + Quality plan; reading works on every plan; only admins delete.
import {
  IMPACT_LABEL,
  LIKELIHOOD_LABEL,
  RISK_KIND_LABEL,
  RISK_KINDS,
  RISK_LEVEL_LABEL,
  RISK_PROBLEMS,
  RISK_REVIEW_MONTHS,
  RISK_REVIEW_MONTHS_MAX,
  RISK_SCOPE_LABEL,
  RISK_SCOPES,
  RISK_TREATMENT_LABEL,
  type RiskCheck,
  type RiskKind,
  type RiskLevel,
  type RiskScope,
  type RiskSummary,
  type RiskTreatment,
  riskLevel,
  TREATMENTS_FOR,
} from "@shared/risk-register";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import type { OrgInfo } from "../lib/types";
import { btnCls, btnGhostCls, Card, ErrorText, Field, inputCls } from "../ui";

export interface RiskItem {
  id: string;
  ref: string;
  kind: RiskKind;
  scope: RiskScope;
  title: string;
  description: string;
  area: string;
  owner: string;
  likelihood: number;
  impact: number;
  treatment: RiskTreatment;
  action: string;
  dueOn: string | null;
  doneOn: string | null;
  effect: string;
  residualLikelihood: number | null;
  residualImpact: number | null;
  assessedOn: string;
  reviewMonths: number;
  caRef: string;
  closedOn: string | null;
  notes: string;
  score: number;
  level: RiskLevel;
  residualScore: number | null;
  nextReviewOn: string | null;
  check: RiskCheck;
  checkText: string;
}

export interface RiskResponse {
  today: string;
  nextRef: string;
  summary: RiskSummary;
  items: RiskItem[];
}

const EMPTY = {
  ref: "",
  kind: "risk" as RiskKind,
  scope: "quality" as RiskScope,
  title: "",
  description: "",
  area: "",
  owner: "",
  likelihood: 3,
  impact: 3,
  treatment: "reduce" as RiskTreatment,
  action: "",
  dueOn: "",
  doneOn: "",
  effect: "",
  residualLikelihood: "",
  residualImpact: "",
  assessedOn: "",
  reviewMonths: RISK_REVIEW_MONTHS,
  caRef: "",
  closedOn: "",
  notes: "",
};
type Form = typeof EMPTY;

const LEVEL_CLS: Record<RiskLevel, string> = {
  low: "bg-stone-100 text-stone-800",
  medium: "bg-amber-100 text-amber-900",
  high: "bg-orange-200 text-orange-950",
  very_high: "bg-red-200 text-red-950",
};

const checkCls = (c: RiskCheck) =>
  RISK_PROBLEMS.includes(c)
    ? "text-red-800"
    : c === "closed" || c === "accepted"
      ? "text-stone-500"
      : "text-stone-700";

const orNull = (s: string) => (s ? s : null);
const numOrNull = (s: string) => (s ? Number(s) : null);

/** Most rows shown before "Show all". */
const SHOWN = 25;

export function RiskRegisterCard({
  orgId,
  info,
  onUpgrade,
}: {
  orgId: string;
  info: OrgInfo;
  onUpgrade: () => void;
}) {
  const qc = useQueryClient();
  const canEdit = info.role !== "viewer";
  const isAdmin = info.role === "owner" || info.role === "admin";
  const level2 = info.profile?.targetLevel === 2;
  const list = useQuery({
    queryKey: ["risks", orgId],
    queryFn: () => api<RiskResponse>(`/api/orgs/${orgId}/risks`),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["risks", orgId] });
    qc.invalidateQueries({ queryKey: ["reviews", orgId] });
  };
  const [form, setForm] = useState<Form>(EMPTY);
  const [editing, setEditing] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [all, setAll] = useState(false);
  const data = list.data;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const reset = () => {
    setForm(EMPTY);
    setEditing(null);
    setOpen(false);
  };
  const payload = () => ({
    ...form,
    ref: form.ref || undefined,
    assessedOn: form.assessedOn || data?.today || "",
    dueOn: orNull(form.dueOn),
    doneOn: orNull(form.doneOn),
    closedOn: orNull(form.closedOn),
    residualLikelihood: numOrNull(form.residualLikelihood),
    residualImpact: numOrNull(form.residualImpact),
  });
  const save = useMutation({
    mutationFn: () =>
      editing
        ? api(`/api/orgs/${orgId}/risks/${editing}`, { method: "PATCH", json: payload() })
        : api(`/api/orgs/${orgId}/risks`, { method: "POST", json: payload() }),
    onSuccess: () => {
      reset();
      refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/api/orgs/${orgId}/risks/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });
  const startEdit = (r: RiskItem) => {
    setEditing(r.id);
    setOpen(true);
    setForm({
      ref: r.ref,
      kind: r.kind,
      scope: r.scope,
      title: r.title,
      description: r.description,
      area: r.area,
      owner: r.owner,
      likelihood: r.likelihood,
      impact: r.impact,
      treatment: r.treatment,
      action: r.action,
      dueOn: r.dueOn ?? "",
      doneOn: r.doneOn ?? "",
      effect: r.effect,
      residualLikelihood: r.residualLikelihood === null ? "" : String(r.residualLikelihood),
      residualImpact: r.residualImpact === null ? "" : String(r.residualImpact),
      assessedOn: r.assessedOn,
      reviewMonths: r.reviewMonths,
      caRef: r.caRef,
      closedOn: r.closedOn ?? "",
      notes: r.notes,
    });
  };
  // Marking a row re-assessed today keeps the scores and moves the next assessment on.
  const reassess = useMutation({
    mutationFn: (r: RiskItem) =>
      api(`/api/orgs/${orgId}/risks/${r.id}`, {
        method: "PATCH",
        json: { assessedOn: data?.today },
      }),
    onSuccess: refresh,
  });
  const blocked = !info.plan.quality;
  const s = data?.summary;
  const shown = data ? (all ? data.items : data.items.slice(0, SHOWN)) : [];
  const treatments = TREATMENTS_FOR[form.kind];
  const needsAction = form.treatment !== "accept" && form.treatment !== "decline";
  const formLevel = riskLevel(form.likelihood * form.impact);
  const scoreSelect = (k: "likelihood" | "impact", label: string, words: readonly string[]) => (
    <Field label={label}>
      <select className={inputCls} value={form[k]} onChange={(e) => set(k, Number(e.target.value))}>
        {[1, 2, 3, 4, 5].map((n) => (
          <option key={n} value={n}>
            {n} {words[n]}
          </option>
        ))}
      </select>
    </Field>
  );
  const residualSelect = (
    k: "residualLikelihood" | "residualImpact",
    label: string,
    words: readonly string[],
  ) => (
    <Field label={label}>
      <select className={inputCls} value={form[k]} onChange={(e) => set(k, e.target.value)}>
        <option value="">Not scored</option>
        {[1, 2, 3, 4, 5].map((n) => (
          <option key={n} value={String(n)}>
            {n} {words[n]}
          </option>
        ))}
      </select>
    </Field>
  );
  const textField = (
    k: "title" | "area" | "owner" | "caRef",
    label: string,
    placeholder?: string,
  ) => (
    <Field label={label}>
      <input
        className={inputCls}
        value={form[k]}
        placeholder={placeholder}
        required={k === "title"}
        onChange={(e) => set(k, e.target.value)}
      />
    </Field>
  );
  return (
    <Card
      title="Risks and opportunities"
      actions={
        data && data.items.length > 0 ? (
          <a className={btnGhostCls} href={`/api/orgs/${orgId}/risks/export.csv`}>
            Download CSV
          </a>
        ) : undefined
      }
    >
      <ErrorText error={list.error} />
      <p className="mb-3 text-sm text-stone-700">
        Each risk or opportunity you have named: how likely and how bad, what you decided to do, who
        owns it, whether it worked, and when you last looked at it. It is the register behind ISO
        9001 6.1 (read the clause in your own copy of the standard)
        {level2 ? (
          <>
            {" "}
            and, for cyber rows, NIST SP 800-171 3.11.1: the re-assessment interval is the frequency
            3.11.1[a] asks you to define, and the assessed dates show you kept to it
          </>
        ) : null}
        . The 1 to 5 scales, the bands and the {RISK_REVIEW_MONTHS}-month default are this app's;
        neither standard sets them. Management reviews pick up the register's figures.
      </p>
      {s && s.total > 0 && (
        <p className="mb-3 text-sm" data-testid="risk-summary">
          {s.openRisks} open risk{s.openRisks === 1 ? "" : "s"} ({s.byLevel.very_high} very high,{" "}
          {s.byLevel.high} high), {s.openOpportunities} open opportunit
          {s.openOpportunities === 1 ? "y" : "ies"}.{" "}
          {s.problems > 0 ? (
            <span className="text-red-800">{s.problems} need action.</span>
          ) : (
            "None need action."
          )}
          {s.nextReviewOn ? ` Next re-assessment due ${s.nextReviewOn}.` : ""}
          {level2 && s.cyberOpen > 0 && s.lastCyberAssessedOn
            ? ` Cyber risks last assessed ${s.lastCyberAssessedOn}.`
            : ""}
        </p>
      )}
      {s && s.openRisks > 0 && <HeatGrid heat={s.heat} />}
      {data && data.items.length === 0 && (
        <p className="mb-3 text-sm text-stone-600">
          No risks or opportunities recorded. Start with the few that keep you up at night: a
          single-source supplier, the one machinist who knows the five-axis, a lost laptop with
          drawings on it, a prime about to flow down a new clause.
        </p>
      )}
      {data && data.items.length > 0 && (
        <div className="mb-4 overflow-x-auto">
          <table className="w-full text-left text-sm" data-testid="risk-register">
            <thead className="text-xs uppercase text-stone-500">
              <tr>
                <th className="py-1 pr-2">No.</th>
                <th className="pr-2">Risk or opportunity</th>
                <th className="pr-2">Score</th>
                <th className="pr-2">Action</th>
                <th className="pr-2">Check</th>
                <th />
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {shown.map((r) => (
                <tr key={r.id} className="align-top">
                  <td className="py-1.5 pr-2 whitespace-nowrap">
                    {r.ref}
                    <span className="block text-xs text-stone-500">{RISK_KIND_LABEL[r.kind]}</span>
                  </td>
                  <td className="pr-2">
                    {r.title}
                    <span className="block text-xs text-stone-500">
                      {[r.area, r.owner, r.scope === "quality" ? "" : "cyber"]
                        .filter(Boolean)
                        .join(", ")}
                    </span>
                  </td>
                  <td className="pr-2 text-xs whitespace-nowrap">
                    {r.kind === "risk" ? (
                      <span
                        className={`rounded px-1.5 py-0.5 ${Object.hasOwn(LEVEL_CLS, r.level) ? LEVEL_CLS[r.level] : ""}`}
                      >
                        {r.score} {RISK_LEVEL_LABEL[r.level]}
                      </span>
                    ) : (
                      r.score
                    )}
                    {r.residualScore !== null && (
                      <span className="block text-stone-500">after: {r.residualScore}</span>
                    )}
                  </td>
                  <td className="pr-2 text-xs">
                    {RISK_TREATMENT_LABEL[r.treatment]}
                    {r.action ? `: ${r.action}` : ""}
                    {r.dueOn && !r.doneOn && (
                      <span className="block text-stone-500">due {r.dueOn}</span>
                    )}
                    {r.doneOn && <span className="block text-stone-500">done {r.doneOn}</span>}
                  </td>
                  <td className={`pr-2 text-xs ${checkCls(r.check)}`}>
                    {r.checkText}
                    {r.nextReviewOn && (
                      <span className="block text-stone-500">re-assess by {r.nextReviewOn}</span>
                    )}
                  </td>
                  <td className="space-x-2 whitespace-nowrap">
                    {canEdit && (
                      <button
                        type="button"
                        className="text-xs underline"
                        onClick={() => startEdit(r)}
                      >
                        Edit
                      </button>
                    )}
                    {canEdit && !blocked && r.check === "reviewDue" && (
                      <button
                        type="button"
                        className="text-xs underline"
                        disabled={reassess.isPending}
                        onClick={() => reassess.mutate(r)}
                        title="Keeps the scores and moves the next assessment on. Edit the row first if the scores changed."
                      >
                        Re-assessed today
                      </button>
                    )}
                    {isAdmin && (
                      <button
                        type="button"
                        className="text-xs text-red-700 underline"
                        onClick={() => {
                          if (window.confirm(`Delete ${r.ref}? The record is gone for good.`))
                            remove.mutate(r.id);
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {data.items.length > SHOWN && (
            <button type="button" className="mt-2 text-xs underline" onClick={() => setAll(!all)}>
              {all ? "Show fewer" : `Show all ${data.items.length}`}
            </button>
          )}
          <ErrorText error={reassess.error} />
        </div>
      )}
      {canEdit && data && !open && (
        <button type="button" className={btnGhostCls} onClick={() => setOpen(true)}>
          Add a risk or opportunity
        </button>
      )}
      {canEdit && data && open && (
        <form
          className="grid gap-3 border-t border-stone-200 pt-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate();
          }}
        >
          <p className="text-sm font-medium sm:col-span-2">
            {editing ? `Edit ${form.ref}` : "Add a risk or opportunity"}
          </p>
          <Field label="No." hint={editing ? undefined : `Left blank: ${data.nextRef}.`}>
            <input
              className={inputCls}
              value={form.ref}
              placeholder={data.nextRef}
              onChange={(e) => set("ref", e.target.value)}
            />
          </Field>
          <Field label="Kind">
            <select
              className={inputCls}
              value={form.kind}
              onChange={(e) => {
                const kind = e.target.value as RiskKind;
                setForm((f) => ({
                  ...f,
                  kind,
                  treatment: TREATMENTS_FOR[kind].includes(f.treatment)
                    ? f.treatment
                    : (TREATMENTS_FOR[kind][0] as RiskTreatment),
                }));
              }}
            >
              {RISK_KINDS.map((k) => (
                <option key={k} value={k}>
                  {RISK_KIND_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          {textField("title", "Name", "Single source for 17-4 bar")}
          <Field label="Scope">
            <select
              className={inputCls}
              value={form.scope}
              onChange={(e) => set("scope", e.target.value as RiskScope)}
            >
              {RISK_SCOPES.map((k) => (
                <option key={k} value={k}>
                  {RISK_SCOPE_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <div className="sm:col-span-2">
            <Field label="What could happen, and why">
              <textarea
                className={inputCls}
                rows={2}
                value={form.description}
                placeholder="One mill makes our 17-4 bar; a strike there stops the turbine-housing job."
                onChange={(e) => set("description", e.target.value)}
              />
            </Field>
          </div>
          {textField("area", "Process or area", "Purchasing, CNC cell, IT")}
          {textField("owner", "Owner")}
          {scoreSelect("likelihood", "Likelihood", LIKELIHOOD_LABEL)}
          {scoreSelect("impact", "Impact", IMPACT_LABEL)}
          {form.kind === "risk" && (
            <p className="text-xs text-stone-600 sm:col-span-2">
              Score {form.likelihood * form.impact}: {RISK_LEVEL_LABEL[formLevel]}.
            </p>
          )}
          <Field label="Treatment">
            <select
              className={inputCls}
              value={form.treatment}
              onChange={(e) => set("treatment", e.target.value as RiskTreatment)}
            >
              {treatments.map((k) => (
                <option key={k} value={k}>
                  {RISK_TREATMENT_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field label={needsAction ? "Action" : "Action (optional)"}>
            <textarea
              className={inputCls}
              rows={2}
              value={form.action}
              placeholder={needsAction ? "Qualify a second mill by March" : "Why it is accepted"}
              onChange={(e) => set("action", e.target.value)}
            />
          </Field>
          <Field label="Due">
            <input
              type="date"
              className={inputCls}
              value={form.dueOn}
              onChange={(e) => set("dueOn", e.target.value)}
            />
          </Field>
          <Field label="Done on">
            <input
              type="date"
              className={inputCls}
              max={data.today}
              value={form.doneOn}
              onChange={(e) => set("doneOn", e.target.value)}
            />
          </Field>
          {form.doneOn && (
            <>
              <div className="sm:col-span-2">
                <Field
                  label="Did it work?"
                  hint="How you checked the action's effect, and what you found."
                >
                  <textarea
                    className={inputCls}
                    rows={2}
                    value={form.effect}
                    placeholder="Second mill shipped two lots on time; first-article passed."
                    onChange={(e) => set("effect", e.target.value)}
                  />
                </Field>
              </div>
              {residualSelect("residualLikelihood", "Likelihood after", LIKELIHOOD_LABEL)}
              {residualSelect("residualImpact", "Impact after", IMPACT_LABEL)}
            </>
          )}
          <Field label="Assessed on">
            <input
              type="date"
              className={inputCls}
              max={data.today}
              required
              value={form.assessedOn || data.today}
              onChange={(e) => set("assessedOn", e.target.value)}
            />
          </Field>
          <Field label="Re-assess every (months)">
            <input
              type="number"
              className={inputCls}
              min={1}
              max={RISK_REVIEW_MONTHS_MAX}
              required
              value={form.reviewMonths}
              onChange={(e) => set("reviewMonths", Number(e.target.value))}
            />
          </Field>
          {textField("caRef", "Corrective action", "CA-012")}
          <Field label="Closed on" hint="The day it stopped applying.">
            <input
              type="date"
              className={inputCls}
              max={data.today}
              value={form.closedOn}
              onChange={(e) => set("closedOn", e.target.value)}
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Notes">
              <textarea
                className={inputCls}
                rows={2}
                value={form.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button type="submit" className={btnCls} disabled={save.isPending || blocked}>
              {editing ? "Save changes" : "Add to register"}
            </button>
            <button type="button" className={btnGhostCls} onClick={reset}>
              Cancel
            </button>
            {blocked && (
              <span className="text-xs text-stone-700">
                Recording risks is part of the Level 2 + Quality plan.{" "}
                {isAdmin ? (
                  <button type="button" className="underline" onClick={onUpgrade}>
                    See plans
                  </button>
                ) : (
                  "Ask an admin of this organization to upgrade."
                )}
              </span>
            )}
          </div>
          <ErrorText error={save.error} />
        </form>
      )}
    </Card>
  );
}

/** The open risks on a 5 x 5 grid, impact up the side (5 at the top), likelihood along the bottom. */
function HeatGrid({ heat }: { heat: number[][] }) {
  const rows = [5, 4, 3, 2, 1];
  return (
    <div className="mb-4 overflow-x-auto">
      <table
        className="text-center text-xs"
        data-testid="risk-heat"
        aria-label="Open risks by likelihood and impact"
      >
        <tbody>
          {rows.map((i) => (
            <tr key={i}>
              <th scope="row" className="pr-2 text-right font-normal text-stone-500">
                {i} {IMPACT_LABEL[i]}
              </th>
              {[1, 2, 3, 4, 5].map((l) => {
                const n = heat[i - 1]?.[l - 1] ?? 0;
                return (
                  <td
                    key={l}
                    className={`h-8 w-10 border border-white ${LEVEL_CLS[riskLevel(i * l)]}`}
                    title={`Likelihood ${l}, impact ${i}: ${n}`}
                  >
                    {n || ""}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr>
            <th />
            {[1, 2, 3, 4, 5].map((l) => (
              <th key={l} scope="col" className="pt-1 font-normal text-stone-500">
                {l}
              </th>
            ))}
          </tr>
        </tbody>
      </table>
      <p className="mt-1 text-xs text-stone-500">
        Impact up the side, likelihood along the bottom; open risks, scored before the action.
      </p>
    </div>
  );
}
