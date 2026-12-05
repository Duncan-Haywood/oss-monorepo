// ISO 9001 quality objectives (6.2), shown on the Reviews tab: the register with each objective's
// last twelve months, a form to add one, and a month's result recorded in two fields. The management
// review's "Quality objectives" input fills itself from these results. The checks run on the server
// (@shared/quality-objectives); this view shows them. Readable on every plan; recording needs
// Level 2 + Quality.
import {
  FEED_DEFAULTS,
  FEED_LABEL,
  feedSource,
  figure,
  MISSED_RUN_FOR_CA,
  type MonthlyResult,
  meetsTarget,
  OBJECTIVE_FEEDS,
  type ObjectiveDirection,
  type ObjectiveFeed,
  targetText,
} from "@shared/quality-objectives";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "../lib/api";
import { btnCls, btnGhostCls, Card, ErrorText, Field, inputCls } from "../ui";
import { ShipmentsImport } from "./ShipmentsImport";

export interface ObjectiveItem {
  id: string;
  title: string;
  measure: string;
  unit: string;
  direction: ObjectiveDirection;
  target: number;
  owner: string;
  startMonth: string;
  retiredOn: string | null;
  /** "manual", or the NCR-log figure the results fill from. */
  feed: ObjectiveFeed;
  results: MonthlyResult[];
  standing: {
    met: number;
    recorded: number;
    missing: string[];
    latest: (MonthlyResult & { met: boolean }) | null;
    /** The latest results missed in a row (YYYY-MM, oldest first). */
    missedRun: string[];
    correctiveActionRef: string | null;
  };
}

export interface ObjectivesResponse {
  today: string;
  items: ObjectiveItem[];
}

/** The month before `today`'s: the one a result is usually being entered for. */
export function lastMonth(today: string): string {
  const y = Number(today.slice(0, 4));
  const m = Number(today.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

const EXAMPLES = [
  "On-time delivery: orders shipped on or before the promised date, at least 95% (from your ERP's shipments file)",
  "Customer returns: parts returned / parts shipped, at most 500 ppm",
  "First article passed first time, at least 90%",
  "Scrap cost, at most a set amount a month (fills itself from the NCR log)",
  "Gauges calibrated on time, at least 100% (fills itself from the gauge list)",
];

export function ObjectivesCard({ orgId, canRecord }: { orgId: string; canRecord: boolean }) {
  const qc = useQueryClient();
  const key = ["quality-objectives", orgId];
  const list = useQuery({
    queryKey: key,
    queryFn: () => api<ObjectivesResponse>(`/api/orgs/${orgId}/quality-objectives`),
  });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: key });
    // A draft review's figures read the results.
    qc.invalidateQueries({ queryKey: ["reviews", orgId] });
  };
  const [adding, setAdding] = useState(false);
  const data = list.data;
  const active = data?.items.filter((o) => !o.retiredOn) ?? [];
  const retired = data?.items.filter((o) => o.retiredOn) ?? [];
  return (
    <Card
      title="Quality objectives (ISO 9001 6.2)"
      actions={
        data?.items.some((o) => o.results.length) ? (
          <a className={btnGhostCls} href={`/api/orgs/${orgId}/quality-objectives/export.csv`}>
            Results CSV
          </a>
        ) : undefined
      }
    >
      <ErrorText error={list.error} />
      <p className="mb-3 text-sm text-stone-700">
        The few numbers the shop has decided to hit, each with its target and a result per month.
        Record them here and the management review's quality objectives input fills itself in for
        its period: months met, the latest result, and months with nothing recorded. NCR counts,
        pieces found wrong and scrap cost can fill themselves from the NCR log each month, and
        calibrations done on time and gauges found out of tolerance from the gauge list. On-time
        delivery can be worked out from the shipments file your ERP exports.
      </p>
      {data && data.items.length === 0 && (
        <p className="mb-3 text-sm text-stone-600">
          No objectives yet. Common ones in small shops: {EXAMPLES.join("; ")}.
        </p>
      )}
      {active.length > 0 && (
        <ul className="mb-3 divide-y divide-stone-100">
          {active.map((o) => (
            <ObjectiveRow
              key={o.id}
              orgId={orgId}
              o={o}
              today={data?.today ?? ""}
              canRecord={canRecord}
              onChanged={refresh}
            />
          ))}
        </ul>
      )}
      {retired.length > 0 && (
        <details className="mb-3 text-sm">
          <summary className="cursor-pointer text-stone-700">
            {retired.length} retired objective{retired.length === 1 ? "" : "s"}
          </summary>
          <ul className="divide-y divide-stone-100">
            {retired.map((o) => (
              <ObjectiveRow
                key={o.id}
                orgId={orgId}
                o={o}
                today={data?.today ?? ""}
                canRecord={canRecord}
                onChanged={refresh}
              />
            ))}
          </ul>
        </details>
      )}
      {canRecord &&
        data &&
        (adding ? (
          <NewObjective
            orgId={orgId}
            today={data.today}
            onDone={() => {
              setAdding(false);
              refresh();
            }}
            onCancel={() => setAdding(false)}
          />
        ) : (
          <button type="button" className={btnGhostCls} onClick={() => setAdding(true)}>
            Add an objective
          </button>
        ))}
    </Card>
  );
}

function standingText(o: ObjectiveItem): string {
  const s = o.standing;
  if (!s.latest) return "No results in the last twelve months.";
  const parts = [
    `Met in ${s.met} of ${s.recorded} month${s.recorded === 1 ? "" : "s"} recorded in the last twelve`,
    `latest ${s.latest.month}: ${figure(s.latest.value, o.unit)}${s.latest.met ? "" : ", short of the target"}`,
  ];
  if (s.missing.length)
    parts.push(`no result for ${s.missing.length} month${s.missing.length === 1 ? "" : "s"}`);
  return `${parts.join("; ")}.`;
}

function ObjectiveRow({
  orgId,
  o,
  today,
  canRecord,
  onChanged,
}: {
  orgId: string;
  o: ObjectiveItem;
  today: string;
  canRecord: boolean;
  onChanged: () => void;
}) {
  const url = `/api/orgs/${orgId}/quality-objectives/${o.id}`;
  const [open, setOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  // Months as YYYY-MM compare as strings: the later of last month and the first month.
  const [month, setMonth] = useState(() => [lastMonth(today), o.startMonth].sort()[1] ?? "");
  const [value, setValue] = useState("");
  const [note, setNote] = useState("");
  const record = useMutation({
    mutationFn: () =>
      api(`${url}/results/${month}`, {
        method: "PUT",
        json: { value: Number(value), note },
      }),
    onSuccess: () => {
      setValue("");
      setNote("");
      onChanged();
    },
  });
  const removeResult = useMutation({
    mutationFn: (m: string) => api(`${url}/results/${m}`, { method: "DELETE" }),
    onSuccess: onChanged,
  });
  const retire = useMutation({
    mutationFn: (retiredOn: string | null) => api(url, { method: "PATCH", json: { retiredOn } }),
    onSuccess: onChanged,
  });
  const remove = useMutation({
    mutationFn: () => api(url, { method: "DELETE" }),
    onSuccess: onChanged,
  });
  const raise = useMutation({
    mutationFn: () => api(`${url}/corrective-action`, { method: "POST", json: {} }),
    onSuccess: onChanged,
  });
  const relink = useMutation({
    mutationFn: (feed: ObjectiveFeed) => api(url, { method: "PATCH", json: { feed } }),
    onSuccess: onChanged,
  });
  const fed = o.feed !== "manual";
  const typing = canRecord && !o.retiredOn && !fed;
  const latest = o.standing.latest;
  const run = o.standing.missedRun;
  return (
    <li className="py-2 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-medium text-stone-900">
            {o.title}{" "}
            <span className="font-normal text-stone-600">
              ({targetText(o)}
              {o.owner ? `, ${o.owner}` : ""})
            </span>
            {o.retiredOn && (
              <span className="ml-1 text-xs text-stone-500">retired {o.retiredOn}</span>
            )}
          </p>
          <p className="text-xs text-stone-500">{o.measure}</p>
          {fed && (
            <p className="text-xs text-stone-600">
              Fills itself from {feedSource(o.feed)} once each month ends ({FEED_LABEL[o.feed]}).
            </p>
          )}
          <p className={`text-xs ${latest && !latest.met ? "text-amber-800" : "text-stone-700"}`}>
            {standingText(o)}
          </p>
          {o.standing.correctiveActionRef ? (
            <p className="text-xs text-stone-700">
              Corrective action {o.standing.correctiveActionRef} raised on the {run.length} months
              missed running (the log on the Audits tab).
            </p>
          ) : (
            run.length >= MISSED_RUN_FOR_CA &&
            canRecord &&
            !o.retiredOn && (
              <div className="mt-1">
                <button
                  type="button"
                  className={btnGhostCls}
                  disabled={raise.isPending}
                  onClick={() => raise.mutate()}
                >
                  Raise a corrective action
                </button>
                <span className="ml-2 text-xs text-stone-600">
                  Missed {run.length} months running ({run.join(", ")}): opens the next CA number in
                  the log, filled in from these results.
                </span>
                <ErrorText error={raise.error} />
              </div>
            )
          )}
        </div>
        <button type="button" className={btnGhostCls} onClick={() => setOpen(!open)}>
          {open ? "Close" : typing ? "Record a month" : "Results"}
        </button>
      </div>
      {open && (
        <div className="mt-2 space-y-2 rounded border border-stone-200 p-3">
          {typing && (
            <form
              className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_2fr_auto]"
              onSubmit={(e) => {
                e.preventDefault();
                record.mutate();
              }}
            >
              <Field label="Month">
                <input
                  className={inputCls}
                  type="month"
                  required
                  min={o.startMonth}
                  max={today.slice(0, 7)}
                  value={month}
                  onChange={(e) => setMonth(e.target.value)}
                />
              </Field>
              <Field label={`Result${o.unit ? ` (${o.unit})` : ""}`}>
                <input
                  className={inputCls}
                  type="number"
                  step="any"
                  required
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </Field>
              <Field label="Note">
                <input
                  className={inputCls}
                  placeholder="Optional: why it moved"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
              </Field>
              <button type="submit" className={btnCls} disabled={record.isPending || !value}>
                Save
              </button>
            </form>
          )}
          {!fed &&
            !o.retiredOn &&
            (importing ? (
              <ShipmentsImport
                orgId={orgId}
                objectiveId={o.id}
                unit={o.unit}
                today={today}
                canAdd={canRecord}
                onImported={onChanged}
                onClose={() => setImporting(false)}
              />
            ) : (
              <p className="text-xs text-stone-600">
                <button type="button" className="underline" onClick={() => setImporting(true)}>
                  Fill from a shipments file
                </button>{" "}
                for on-time delivery: the order lines your ERP exports, with promised and ship
                dates, worked out month by month.
              </p>
            ))}
          {o.results.length === 0 ? (
            <p className="text-xs text-stone-500">No results recorded.</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="text-left text-stone-500">
                  <th className="py-1">Month</th>
                  <th>Result</th>
                  <th>Target met</th>
                  <th>Note</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {[...o.results].reverse().map((r) => (
                  <tr key={r.month} className="border-t border-stone-100">
                    <td className="py-1">{r.month}</td>
                    <td>{figure(r.value, o.unit)}</td>
                    <td className={meetsTarget(o, r.value) ? "text-green-800" : "text-amber-800"}>
                      {meetsTarget(o, r.value) ? "yes" : "no"}
                    </td>
                    <td>
                      {r.note}
                      {r.correctiveActionRef && (
                        <span className="ml-1 text-stone-500">({r.correctiveActionRef})</span>
                      )}
                    </td>
                    <td className="text-right">
                      {typing && (
                        <button
                          type="button"
                          className="underline"
                          aria-label={`Remove the result for ${r.month}`}
                          onClick={() => {
                            if (window.confirm(`Remove the result for ${r.month}?`))
                              removeResult.mutate(r.month);
                          }}
                        >
                          Remove
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {canRecord && !o.retiredOn && (
            <label className="flex flex-wrap items-center gap-2 text-xs text-stone-700">
              Results come from
              <select
                className={`${inputCls} sm:w-auto`}
                value={o.feed}
                disabled={relink.isPending}
                onChange={(e) => {
                  const feed = e.target.value as ObjectiveFeed;
                  const warn =
                    feed === "manual"
                      ? "Enter results by hand from now on? The months already filled stay as they are."
                      : `Fill this objective from ${feedSource(feed)}? Every ended month from ${o.startMonth} is rewritten from it${o.results.length ? ", replacing the results typed in" : ""}.`;
                  if (window.confirm(warn)) relink.mutate(feed);
                }}
              >
                {OBJECTIVE_FEEDS.map((f) => (
                  <option key={f} value={f}>
                    {FEED_LABEL[f]}
                  </option>
                ))}
              </select>
            </label>
          )}
          {canRecord && (
            <div className="flex flex-wrap gap-2">
              {o.retiredOn ? (
                <button type="button" className={btnGhostCls} onClick={() => retire.mutate(null)}>
                  Track again
                </button>
              ) : (
                <button
                  type="button"
                  className={btnGhostCls}
                  onClick={() => {
                    if (
                      window.confirm(
                        "Retire this objective? Its results stay on the record and in past reviews.",
                      )
                    )
                      retire.mutate(today);
                  }}
                >
                  Retire
                </button>
              )}
              {o.results.length === 0 && (
                <button
                  type="button"
                  className={btnGhostCls}
                  onClick={() => {
                    if (window.confirm("Delete this objective?")) remove.mutate();
                  }}
                >
                  Delete
                </button>
              )}
            </div>
          )}
          <ErrorText
            error={
              record.error ?? removeResult.error ?? retire.error ?? remove.error ?? relink.error
            }
          />
        </div>
      )}
    </li>
  );
}

function NewObjective({
  orgId,
  today,
  onDone,
  onCancel,
}: {
  orgId: string;
  today: string;
  onDone: () => void;
  onCancel: () => void;
}) {
  const [f, setF] = useState({
    title: "",
    measure: "",
    unit: "%",
    direction: "at_least" as ObjectiveDirection,
    target: "",
    owner: "",
    startMonth: `${today.slice(0, 4)}-01`,
    feed: "manual" as ObjectiveFeed,
  });
  const create = useMutation({
    mutationFn: () =>
      api(`/api/orgs/${orgId}/quality-objectives`, {
        method: "POST",
        json: { ...f, target: Number(f.target) },
      }),
    onSuccess: onDone,
  });
  return (
    <form
      className="space-y-3 rounded border border-stone-200 p-3"
      onSubmit={(e) => {
        e.preventDefault();
        create.mutate();
      }}
    >
      <Field
        label="Results come from"
        hint="The NCR log and gauge list ones fill every ended month from the first month; no typing"
      >
        <select
          className={inputCls}
          value={f.feed}
          onChange={(e) => {
            const feed = e.target.value as ObjectiveFeed;
            // A record's figure comes with its measure, unit and the usual direction (a count or a
            // cost is a ceiling, calibrations on time a floor).
            setF(feed === "manual" ? { ...f, feed } : { ...f, feed, ...FEED_DEFAULTS[feed] });
          }}
        >
          {OBJECTIVE_FEEDS.map((x) => (
            <option key={x} value={x}>
              {FEED_LABEL[x]}
            </option>
          ))}
        </select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Objective">
          <input
            className={inputCls}
            required
            placeholder="On-time delivery"
            value={f.title}
            onChange={(e) => setF({ ...f, title: e.target.value })}
          />
        </Field>
        <Field label="Owner">
          <input
            className={inputCls}
            placeholder="Name or role"
            value={f.owner}
            onChange={(e) => setF({ ...f, owner: e.target.value })}
          />
        </Field>
      </div>
      <Field label="How it is measured">
        <input
          className={inputCls}
          required
          placeholder="Orders shipped on or before the promised date / orders shipped"
          value={f.measure}
          onChange={(e) => setF({ ...f, measure: e.target.value })}
        />
      </Field>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Target is">
          <select
            className={inputCls}
            value={f.direction}
            onChange={(e) => setF({ ...f, direction: e.target.value as ObjectiveDirection })}
          >
            <option value="at_least">at least</option>
            <option value="at_most">at most</option>
          </select>
        </Field>
        <Field label="Target">
          <input
            className={inputCls}
            type="number"
            step="any"
            required
            value={f.target}
            onChange={(e) => setF({ ...f, target: e.target.value })}
          />
        </Field>
        <Field label="Unit" hint="%, ppm, returns, days">
          <input
            className={inputCls}
            value={f.unit}
            onChange={(e) => setF({ ...f, unit: e.target.value })}
          />
        </Field>
        <Field label="First month">
          <input
            className={inputCls}
            type="month"
            required
            value={f.startMonth}
            onChange={(e) => setF({ ...f, startMonth: e.target.value })}
          />
        </Field>
      </div>
      <ErrorText error={create.error} />
      <div className="flex gap-2">
        <button type="submit" className={btnCls} disabled={create.isPending}>
          Add objective
        </button>
        <button type="button" className={btnGhostCls} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
