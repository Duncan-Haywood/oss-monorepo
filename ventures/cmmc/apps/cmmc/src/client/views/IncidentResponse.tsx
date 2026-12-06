// Incident response plan and tests (IR.L2-3.6.1, 3.6.2[c]-[d], 3.6.3), shown under the incident
// register. The objectives, the next test date and the approval check come from the server
// (@shared/incident-response); this view edits the plan and records tests.
import {
  type IrAction,
  type IrAttention,
  type IrContact,
  type IrObjective,
  type IrPhase,
  type IrPlanFields,
  type IrTestKind,
  irSummaryLine,
} from "@shared/incident-response";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import type { OrgInfo } from "../lib/types";
import { btnCls, btnGhostCls, Card, ErrorText, Field, inputCls } from "../ui";

export interface IrTestItem {
  id: string;
  heldOn: string;
  kind: IrTestKind;
  scenario: string;
  participants: string;
  phases: IrPhase[];
  findings: string;
  actions: IrAction[];
}

export interface IrResponse {
  today: string;
  plan: IrPlanFields | null;
  approvalProblems: string[];
  tests: IrTestItem[];
  objectives: IrObjective[];
  attention: IrAttention;
  phases: { key: IrPhase; label: string; objective: string; hint: string }[];
  kindOptions: { key: IrTestKind; label: string }[];
  intervals: number[];
  defaultExternalAuthorities: string;
  quotes: { certificate: string; certificateWhere: string };
}

type PlanForm = Omit<IrPlanFields, "approvedOn" | "approvedBy" | "certificateExpires"> & {
  certificateExpires: string;
};

const planForm = (p: IrPlanFields | null, defaultExternal: string): PlanForm => ({
  lead: p?.lead ?? "",
  deputy: p?.deputy ?? "",
  dibnetReporter: p?.dibnetReporter ?? "",
  certificateHolder: p?.certificateHolder ?? "",
  certificateExpires: p?.certificateExpires ?? "",
  internalOfficials: p?.internalOfficials ?? "",
  externalAuthorities: p?.externalAuthorities || defaultExternal,
  contacts: p?.contacts ?? [],
  phases: { ...(p?.phases ?? {}) },
  testIntervalMonths: p?.testIntervalMonths ?? 12,
});

type TestForm = Omit<IrTestItem, "id">;
const emptyTest = (today: string): TestForm => ({
  heldOn: today,
  kind: "tabletop",
  scenario: "",
  participants: "",
  phases: [],
  findings: "",
  actions: [],
});

export function IncidentResponsePanel({ orgId, info }: { orgId: string; info: OrgInfo }) {
  const qc = useQueryClient();
  const canEdit = info.role !== "viewer";
  const isAdmin = info.role === "owner" || info.role === "admin";
  const key = ["incident-response", orgId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<IrResponse>(`/api/orgs/${orgId}/incident-response`),
  });
  const refresh = () => qc.invalidateQueries({ queryKey: key });
  const [plan, setPlan] = useState<PlanForm | null>(null);
  const [approver, setApprover] = useState("");
  const [test, setTest] = useState<TestForm | null>(null);
  const [editingTest, setEditingTest] = useState<string | null>(null);

  const savePlan = useMutation({
    mutationFn: (p: PlanForm) =>
      api(`/api/orgs/${orgId}/incident-response/plan`, {
        method: "PUT",
        json: { ...p, certificateExpires: p.certificateExpires || null },
      }),
    onSuccess: () => {
      setPlan(null);
      refresh();
    },
  });
  const approve = useMutation({
    mutationFn: () =>
      api(`/api/orgs/${orgId}/incident-response/plan/approve`, {
        method: "POST",
        json: { approvedBy: approver },
      }),
    onSuccess: refresh,
  });
  const saveTest = useMutation({
    mutationFn: (t: TestForm) =>
      editingTest
        ? api(`/api/orgs/${orgId}/incident-response/tests/${editingTest}`, {
            method: "PATCH",
            json: t,
          })
        : api(`/api/orgs/${orgId}/incident-response/tests`, { method: "POST", json: t }),
    onSuccess: () => {
      setTest(null);
      setEditingTest(null);
      refresh();
    },
  });
  const markDone = useMutation({
    mutationFn: ({ t, i }: { t: IrTestItem; i: number }) =>
      api(`/api/orgs/${orgId}/incident-response/tests/${t.id}`, {
        method: "PATCH",
        json: {
          actions: t.actions.map((a, j) => (j === i ? { ...a, doneOn: q.data?.today ?? null } : a)),
        },
      }),
    onSuccess: refresh,
  });
  const removeTest = useMutation({
    mutationFn: (id: string) =>
      api(`/api/orgs/${orgId}/incident-response/tests/${id}`, { method: "DELETE" }),
    onSuccess: refresh,
  });

  const d = q.data;
  if (q.error) return <ErrorText error={q.error} />;
  if (!d) return null;
  const approved = !!d.plan?.approvedOn;

  return (
    <div className="space-y-4">
      <Card
        title="Incident response plan (3.6.1, 3.6.2, 3.6.3)"
        actions={
          <div className="flex gap-2">
            {d.plan && (
              <a className={btnGhostCls} href={`/api/orgs/${orgId}/incident-response/plan.docx`}>
                Download plan (Word)
              </a>
            )}
            {d.plan && (
              <a className={btnGhostCls} href={`/api/orgs/${orgId}/incident-response/plan.md`}>
                Markdown
              </a>
            )}
            {canEdit && !plan && (
              <button
                type="button"
                className={btnCls}
                onClick={() => setPlan(planForm(d.plan, d.defaultExternalAuthorities))}
              >
                {d.plan ? "Edit plan" : "Write the plan"}
              </button>
            )}
          </div>
        }
      >
        <p className="text-sm text-stone-700">{irSummaryLine(d.attention)}</p>
        <p className="mt-1 text-xs text-stone-500">
          Assessors ask for a written plan, the people and authorities who are told, and a record
          that the plan was tested. NIST SP 800-171 sets no test interval: the plan's interval is
          your choice. Changing an approved plan returns it to draft.
        </p>
        <ul className="mt-3 space-y-1 text-sm" aria-label="Assessment objectives">
          {d.objectives.map((o) => (
            <li key={o.objective} className="flex gap-2">
              <span className={o.met ? "text-green-700" : "text-amber-700"} aria-hidden>
                {o.met ? "✓" : "○"}
              </span>
              <span>
                <span className="font-mono text-xs">{o.objective}</span> {o.text}{" "}
                <span className="text-stone-500">{o.note}</span>
              </span>
            </li>
          ))}
        </ul>
        {isAdmin && d.plan && !approved && !plan && (
          <div className="mt-3 rounded border border-stone-200 p-3">
            {d.approvalProblems.length > 0 ? (
              <>
                <p className="text-sm font-medium">Before the plan can be approved:</p>
                <ul className="ml-5 list-disc text-sm text-stone-700">
                  {d.approvalProblems.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              </>
            ) : (
              <div className="flex flex-wrap items-end gap-2">
                <Field label="Approved by (name and title)">
                  <input
                    className={inputCls}
                    value={approver}
                    onChange={(e) => setApprover(e.target.value)}
                  />
                </Field>
                <button
                  type="button"
                  className={btnCls}
                  disabled={!approver.trim() || approve.isPending}
                  onClick={() => approve.mutate()}
                >
                  Approve the plan
                </button>
              </div>
            )}
            <ErrorText error={approve.error} />
          </div>
        )}
        {plan && (
          <PlanEditor
            form={plan}
            setForm={setPlan}
            data={d}
            pending={savePlan.isPending}
            error={savePlan.error}
            onSave={() => savePlan.mutate(plan)}
            onCancel={() => setPlan(null)}
          />
        )}
      </Card>

      <Card
        title="Incident response tests (3.6.3)"
        actions={
          canEdit &&
          !test && (
            <button
              type="button"
              className={btnCls}
              onClick={() => {
                setEditingTest(null);
                setTest(emptyTest(d.today));
              }}
            >
              Record a test
            </button>
          )
        }
      >
        <p className="text-sm text-stone-700">
          A tabletop exercise counts: the people on the plan talk through a scenario (ransomware on
          the CAM PC, a phished mailbox holding drawings) phase by phase, and you write down what
          worked and what to fix. A real incident reviewed afterwards can count too.
        </p>
        {test && (
          <TestEditor
            form={test}
            setForm={setTest}
            data={d}
            pending={saveTest.isPending}
            error={saveTest.error}
            onSave={() => saveTest.mutate(test)}
            onCancel={() => {
              setTest(null);
              setEditingTest(null);
            }}
          />
        )}
        {d.tests.length === 0 && !test && (
          <p className="mt-2 text-sm text-stone-500">No tests recorded yet.</p>
        )}
        <ul className="mt-3 space-y-3">
          {d.tests.map((t) => (
            <li key={t.id} className="rounded border border-stone-200 p-3 text-sm">
              <p className="font-medium">
                {t.heldOn}: {d.kindOptions.find((k) => k.key === t.kind)?.label ?? t.kind}
              </p>
              <p className="whitespace-pre-line text-stone-700">{t.scenario}</p>
              {t.phases.length > 0 && (
                <p className="text-xs text-stone-500">
                  Phases:{" "}
                  {d.phases
                    .filter((p) => t.phases.includes(p.key))
                    .map((p) => p.label)
                    .join(", ")}
                </p>
              )}
              {t.actions.length > 0 && (
                <ul className="mt-2 space-y-1">
                  {t.actions.map((a, i) => (
                    // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id; every input is controlled
                    <li key={`${t.id}-${i}`} className="flex flex-wrap items-center gap-2">
                      <span className={a.doneOn ? "line-through text-stone-500" : ""}>
                        {a.text}
                      </span>
                      <span className="text-xs text-stone-500">
                        {[a.owner, a.dueOn && `due ${a.dueOn}`, a.doneOn && `done ${a.doneOn}`]
                          .filter(Boolean)
                          .join(", ")}
                      </span>
                      {canEdit && !a.doneOn && (
                        <button
                          type="button"
                          className="text-xs underline"
                          onClick={() => markDone.mutate({ t, i })}
                        >
                          Mark done
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              <div className="mt-2 flex flex-wrap gap-2">
                <a
                  className={btnGhostCls}
                  href={`/api/orgs/${orgId}/incident-response/tests/${t.id}/record.docx`}
                >
                  Download record (Word)
                </a>
                <a
                  className={btnGhostCls}
                  href={`/api/orgs/${orgId}/incident-response/tests/${t.id}/record.md`}
                >
                  Markdown
                </a>
                {canEdit && (
                  <button
                    type="button"
                    className={btnGhostCls}
                    onClick={() => {
                      setEditingTest(t.id);
                      const { id: _id, ...rest } = t;
                      setTest(rest);
                    }}
                  >
                    Edit
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    className={btnGhostCls}
                    onClick={() => {
                      if (window.confirm("Delete this test record? It is evidence for 3.6.3."))
                        removeTest.mutate(t.id);
                    }}
                  >
                    Delete
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
        <ErrorText error={markDone.error ?? removeTest.error} />
      </Card>
    </div>
  );
}

function PlanEditor({
  form,
  setForm,
  data,
  pending,
  error,
  onSave,
  onCancel,
}: {
  form: PlanForm;
  setForm: (f: PlanForm) => void;
  data: IrResponse;
  pending: boolean;
  error: unknown;
  onSave: () => void;
  onCancel: () => void;
}) {
  const set = <K extends keyof PlanForm>(k: K, v: PlanForm[K]) => setForm({ ...form, [k]: v });
  const setContact = (i: number, c: Partial<IrContact>) =>
    set(
      "contacts",
      form.contacts.map((x, j) => (j === i ? { ...x, ...c } : x)),
    );
  const line = (
    k: "lead" | "deputy" | "dibnetReporter" | "certificateHolder",
    label: string,
    hint?: string,
  ) => (
    <Field label={label} hint={hint}>
      <input className={inputCls} value={form[k]} onChange={(e) => set(k, e.target.value)} />
    </Field>
  );
  return (
    <form
      className="mt-4 space-y-3 border-t border-stone-200 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        {line("lead", "Incident response lead")}
        {line("deputy", "Deputy")}
        {line("dibnetReporter", "Files the report at dibnet.dod.mil")}
        {line(
          "certificateHolder",
          "Holds the medium assurance certificate",
          "DFARS 252.204-7012(c)(3): a DIBNet report needs one. Get it before an incident, not during the 72 hours.",
        )}
        <Field label="Certificate expires">
          <input
            type="date"
            className={inputCls}
            value={form.certificateExpires}
            onChange={(e) => set("certificateExpires", e.target.value)}
          />
        </Field>
        <Field label="Test the plan at least every" hint="Your choice; NIST sets no interval.">
          <select
            className={inputCls}
            value={form.testIntervalMonths}
            onChange={(e) => set("testIntervalMonths", Number(e.target.value))}
          >
            {data.intervals.map((m) => (
              <option key={m} value={m}>
                {m} months
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field
        label="Told inside the company (3.6.2[d])"
        hint="Owner, general manager, the CUI program lead..."
      >
        <textarea
          className={inputCls}
          rows={2}
          value={form.internalOfficials}
          onChange={(e) => set("internalOfficials", e.target.value)}
        />
      </Field>
      <Field
        label="Told outside the company (3.6.2[c])"
        hint="Prefilled with what DFARS 252.204-7012 names; edit to fit your contracts."
      >
        <textarea
          className={inputCls}
          rows={3}
          value={form.externalAuthorities}
          onChange={(e) => set("externalAuthorities", e.target.value)}
        />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Contacts (MSP, cyber insurer, counsel...)</legend>
        {form.contacts.map((c, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id; every input is controlled
          <div key={`c-${i}`} className="grid gap-2 sm:grid-cols-4">
            <input
              aria-label="Contact role"
              placeholder="Role"
              className={inputCls}
              value={c.role}
              onChange={(e) => setContact(i, { role: e.target.value })}
            />
            <input
              aria-label="Contact name"
              placeholder="Name"
              className={inputCls}
              value={c.name}
              onChange={(e) => setContact(i, { name: e.target.value })}
            />
            <input
              aria-label="Contact phone or email"
              placeholder="Phone or email"
              className={inputCls}
              value={c.how}
              onChange={(e) => setContact(i, { how: e.target.value })}
            />
            <button
              type="button"
              className={btnGhostCls}
              onClick={() =>
                set(
                  "contacts",
                  form.contacts.filter((_, j) => j !== i),
                )
              }
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className={btnGhostCls}
          onClick={() => set("contacts", [...form.contacts, { role: "", name: "", how: "" }])}
        >
          Add a contact
        </button>
      </fieldset>
      {data.phases.map((p) => (
        <Field key={p.key} label={`${p.label} (${p.objective})`} hint={p.hint}>
          <textarea
            className={inputCls}
            rows={3}
            value={form.phases[p.key] ?? ""}
            onChange={(e) => set("phases", { ...form.phases, [p.key]: e.target.value })}
          />
        </Field>
      ))}
      <div className="flex gap-2">
        <button type="submit" className={btnCls} disabled={pending}>
          Save plan
        </button>
        <button type="button" className={btnGhostCls} onClick={onCancel}>
          Cancel
        </button>
      </div>
      <ErrorText error={error} />
    </form>
  );
}

function TestEditor({
  form,
  setForm,
  data,
  pending,
  error,
  onSave,
  onCancel,
}: {
  form: TestForm;
  setForm: (f: TestForm) => void;
  data: IrResponse;
  pending: boolean;
  error: unknown;
  onSave: () => void;
  onCancel: () => void;
}) {
  const set = <K extends keyof TestForm>(k: K, v: TestForm[K]) => setForm({ ...form, [k]: v });
  const setAction = (i: number, a: Partial<IrAction>) =>
    set(
      "actions",
      form.actions.map((x, j) => (j === i ? { ...x, ...a } : x)),
    );
  return (
    <form
      className="mt-4 space-y-3 border-t border-stone-200 pt-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Held on">
          <input
            type="date"
            className={inputCls}
            max={data.today}
            value={form.heldOn}
            onChange={(e) => set("heldOn", e.target.value)}
          />
        </Field>
        <Field label="Kind of test">
          <select
            className={inputCls}
            value={form.kind}
            onChange={(e) => set("kind", e.target.value as IrTestKind)}
          >
            {data.kindOptions.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field label="Scenario">
        <textarea
          className={inputCls}
          rows={2}
          value={form.scenario}
          onChange={(e) => set("scenario", e.target.value)}
        />
      </Field>
      <Field label="Participants">
        <input
          className={inputCls}
          value={form.participants}
          onChange={(e) => set("participants", e.target.value)}
        />
      </Field>
      <fieldset>
        <legend className="text-sm font-medium">Phases exercised</legend>
        <div className="mt-1 flex flex-wrap gap-3">
          {data.phases.map((p) => (
            <label key={p.key} className="flex items-center gap-1 text-sm">
              <input
                type="checkbox"
                checked={form.phases.includes(p.key)}
                onChange={(e) =>
                  set(
                    "phases",
                    e.target.checked
                      ? [...form.phases, p.key]
                      : form.phases.filter((x) => x !== p.key),
                  )
                }
              />
              {p.label}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Findings" hint="What worked, what did not, what was missing from the plan.">
        <textarea
          className={inputCls}
          rows={3}
          value={form.findings}
          onChange={(e) => set("findings", e.target.value)}
        />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium">Actions</legend>
        {form.actions.map((a, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows have no id; every input is controlled
          <div key={`a-${i}`} className="grid gap-2 sm:grid-cols-4">
            <input
              aria-label="Action"
              placeholder="Action"
              className={inputCls}
              value={a.text}
              onChange={(e) => setAction(i, { text: e.target.value })}
            />
            <input
              aria-label="Action owner"
              placeholder="Owner"
              className={inputCls}
              value={a.owner}
              onChange={(e) => setAction(i, { owner: e.target.value })}
            />
            <input
              aria-label="Action due"
              type="date"
              className={inputCls}
              value={a.dueOn ?? ""}
              onChange={(e) => setAction(i, { dueOn: e.target.value || null })}
            />
            <button
              type="button"
              className={btnGhostCls}
              onClick={() =>
                set(
                  "actions",
                  form.actions.filter((_, j) => j !== i),
                )
              }
            >
              Remove
            </button>
          </div>
        ))}
        <button
          type="button"
          className={btnGhostCls}
          onClick={() =>
            set("actions", [...form.actions, { text: "", owner: "", dueOn: null, doneOn: null }])
          }
        >
          Add an action
        </button>
      </fieldset>
      <div className="flex gap-2">
        <button type="submit" className={btnCls} disabled={pending || !form.scenario.trim()}>
          Save test
        </button>
        <button type="button" className={btnGhostCls} onClick={onCancel}>
          Cancel
        </button>
      </div>
      <ErrorText error={error} />
    </form>
  );
}
