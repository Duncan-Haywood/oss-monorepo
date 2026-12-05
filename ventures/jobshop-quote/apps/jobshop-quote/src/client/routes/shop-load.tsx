// Shop load: the open jobs (won quotes not shipped) on the machines in due-date order, each
// machine's booked days, and on a quote the lead time its machine work would take behind them.
// The model and its limits are in src/shared/shop-load.ts; the page states them.

import type { ClosedDayDto, QuoteDetailDto } from "@shared/api";
import { federalHolidays } from "@shared/federal-holidays";
import {
  type LeadTime,
  MAX_EXTRA_DAYS,
  type OrderLeadTime,
  type ShopLoad,
} from "@shared/shop-load";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { OpTimeCard } from "../components/op-time";
import { Badge, Button, Card, ErrorText, Field, Input, Select } from "../components/ui";
import { api, orgApi, queryClient } from "../lib/api";
import { canAdmin, canEstimate, useOrg, useOrgId } from "./layout";

type LoadDto = ShopLoad & {
  today: string;
  openWonDays: number;
  closedDays: ClosedDayDto[];
  maxClosedDays: number;
  shiftStart: string | null;
};
interface LeadDto {
  today: string;
  openJobs: number;
  lines: { lineId: string; partNumber: string; breaks: (LeadTime & { text: string | null })[] }[];
  order: OrderLeadTime;
}
interface JobDto {
  dueOn: string | null;
  quantities: Record<string, number>;
  shippedOn: string | null;
  opsDone: Record<string, number>;
}

const hrs = (h: number) => `${Number(h.toFixed(1))} h`;
const days = (d: number) => `${Number(d.toFixed(1))} working day${d === 1 ? "" : "s"}`;

function HoursCell({
  orgId,
  machineId,
  value,
}: {
  orgId: string;
  machineId: string;
  value: number | null;
}) {
  const [text, setText] = useState(value == null ? "" : String(value));
  const save = useMutation({
    mutationFn: () =>
      api(orgApi(orgId, `/shop-load/machines/${encodeURIComponent(machineId)}`), {
        method: "PUT",
        body: { hoursPerDay: text.trim() === "" ? null : Number(text) },
      }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["shop-load", orgId] }),
  });
  return (
    <div className="flex items-center gap-1">
      <Input
        className="w-20"
        inputMode="decimal"
        aria-label="Hours per day"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="not set"
      />
      <Button variant="secondary" onClick={() => save.mutate()} disabled={save.isPending}>
        Save
      </Button>
      {save.error && <ErrorText error={save.error} />}
    </div>
  );
}

/**
 * When the first shift starts: with it saved, the hours of today already past come off each
 * machine's day, so a job planned at 2 pm does not get the morning back. Admins set it.
 */
function ShiftStartCard({
  orgId,
  value,
  hoursGone,
  admin,
}: {
  orgId: string;
  value: string | null;
  hoursGone: number;
  admin: boolean;
}) {
  const [text, setText] = useState(value ?? "");
  const save = useMutation({
    mutationFn: (shiftStart: string | null) =>
      api(orgApi(orgId, "/shop-load/shift-start"), { method: "PUT", body: { shiftStart } }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["shop-load", orgId] }),
  });
  return (
    <Card title="Shift start">
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-stone-600">
          {value === null
            ? "Not set: the plan counts today in full, as if it were the start of the shift."
            : hoursGone > 0
              ? `The first shift starts at ${value} (the shop's time zone): ${hrs(hoursGone)} of today are past and come off each machine's day before anything is planned.`
              : `The first shift starts at ${value} (the shop's time zone): today counts in full until then.`}
        </p>
        {admin && (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              save.mutate(text.trim() === "" ? null : text.trim());
            }}
          >
            <Input
              className="w-24"
              aria-label="Shift start"
              placeholder="07:00"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            <Button variant="secondary" type="submit" disabled={save.isPending}>
              Save
            </Button>
            <span className="text-stone-500">24-hour clock; empty clears it.</span>
            {save.error && <ErrorText error={save.error} />}
          </form>
        )}
      </div>
    </Card>
  );
}

/** The days the shop is closed: listed for everyone, added and deleted by admins. */
function ClosedDaysCard({
  orgId,
  today,
  days: list,
  max,
  admin,
}: {
  orgId: string;
  today: string;
  days: ClosedDayDto[];
  max: number;
  admin: boolean;
}) {
  const [day, setDay] = useState("");
  const [name, setName] = useState("");
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(String(thisYear));
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["shop-load", orgId] });
  const add = useMutation({
    mutationFn: (days: ClosedDayDto[]) =>
      api(orgApi(orgId, "/shop-load/closed-days"), { method: "POST", body: { days } }),
    onSuccess: () => {
      setDay("");
      setName("");
      void refresh();
    },
  });
  const remove = useMutation({
    mutationFn: (d: string) =>
      api(orgApi(orgId, `/shop-load/closed-days/${encodeURIComponent(d)}`), { method: "DELETE" }),
    onSuccess: () => void refresh(),
  });
  const upcoming = list.filter((d) => d.day >= today);
  const past = list.length - upcoming.length;
  return (
    <Card title={`Days the shop is closed (${upcoming.length} ahead)`}>
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-stone-600">
          Weekdays the floor does not run (holidays, a shutdown week). Shop load and every lead time
          skip them like a weekend, so a promise that spans Christmas says so.
          {past > 0 && ` ${past} past day${past === 1 ? "" : "s"} kept; delete them to make room.`}
        </p>
        {upcoming.length === 0 ? (
          <p className="text-stone-600">None listed: every weekday counts as a working day.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {upcoming.map((d) => (
              <li key={d.day} className="flex items-center gap-2">
                <span className="w-24 tabular-nums">{d.day}</span>
                <span className="text-stone-700">{d.name}</span>
                {admin && (
                  <Button
                    variant="secondary"
                    onClick={() => remove.mutate(d.day)}
                    disabled={remove.isPending}
                    aria-label={`Delete ${d.day}`}
                  >
                    Delete
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
        {admin && (
          <>
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Day">
                <Input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
              </Field>
              <Field label="What it is">
                <Input
                  value={name}
                  maxLength={80}
                  placeholder="Day after Thanksgiving"
                  onChange={(e) => setName(e.target.value)}
                />
              </Field>
              <Button
                onClick={() => add.mutate([{ day, name: name.trim() || "Closed" }])}
                disabled={add.isPending || day === "" || list.length >= max}
              >
                Add
              </Button>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <Field label="Year">
                <Input
                  className="w-24"
                  inputMode="numeric"
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                />
              </Field>
              <Button
                variant="secondary"
                disabled={add.isPending || !/^20\d\d$/.test(year)}
                onClick={() =>
                  add.mutate(
                    federalHolidays(Number(year))
                      .filter((h) => h.on >= today)
                      .map((h) => ({ day: h.on, name: h.name })),
                  )
                }
              >
                Add that year's federal holidays
              </Button>
              <span className="text-stone-500">
                Then delete the ones the shop works. Days already listed keep their name.
              </span>
            </div>
          </>
        )}
        <ErrorText error={add.error ?? remove.error} />
      </div>
    </Card>
  );
}

export function ShopLoadPage() {
  const orgId = useOrgId();
  const role = useOrg(orgId).data?.role;
  const q = useQuery({
    queryKey: ["shop-load", orgId],
    queryFn: () => api<LoadDto>(orgApi(orgId, "/shop-load")),
  });
  const r = q.data;
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-lg font-semibold text-stone-900">Shop load</h1>
      {q.error && <ErrorText error={q.error} />}
      <Card>
        <p className="text-sm text-stone-700">
          Open jobs are won quotes not marked shipped (won in the last {r?.openWonDays ?? 90} days,
          or with a due date saved). They go on the machines by due date, each part's operations in
          the estimate's order, at each machine's hours a day, Monday to Friday, skipping the days
          the shop is closed. It is an estimate, not a schedule: finishing and outside services are
          not counted, so add their days. Record the operations done on a job's quote page (its Job
          card) and only what is left is planned. Time clocked on an operation not yet marked done
          (the traveler's QR page) comes off its quoted time; one clocked past its quoted time
          counts nothing left and is flagged, since the machine is still on it. An operation with a
          clock running now (the part's next one, every one before it marked done) goes on its
          machine first, ahead of jobs due earlier, since the floor finishes what is in the machine
          before the next setup. With the shift start saved, the hours of today already past come
          off each machine's day first. A machine left idle while a part waits on its previous
          operation takes a later job's operation that is ready and fits whole in that time, without
          moving anything already planned; the idle hours that remain show beside the booked-until
          day. Mark a job shipped there too.
        </p>
      </Card>
      {r && (
        <ShiftStartCard
          key={r.shiftStart ?? ""}
          orgId={orgId}
          value={r.shiftStart}
          hoursGone={r.hoursGone}
          admin={canAdmin(role)}
        />
      )}
      {r && (
        <ClosedDaysCard
          orgId={orgId}
          today={r.today}
          days={r.closedDays}
          max={r.maxClosedDays}
          admin={canAdmin(role)}
        />
      )}
      {r && (
        <Card title="Machines">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-stone-500">
                <tr>
                  <th className="py-1 pr-3">Machine</th>
                  <th className="py-1 pr-3">Hours a day</th>
                  <th className="py-1 pr-3">Open work</th>
                  <th className="py-1 pr-3">Booked until</th>
                </tr>
              </thead>
              <tbody>
                {r.machines.map((m) => (
                  <tr key={m.id} className="border-t border-stone-100">
                    <td className="py-1 pr-3">{m.name}</td>
                    <td className="py-1 pr-3">
                      {canAdmin(role) ? (
                        <HoursCell orgId={orgId} machineId={m.id} value={m.hoursPerDay} />
                      ) : (
                        (m.hoursPerDay ?? "not set")
                      )}
                    </td>
                    <td className="py-1 pr-3">
                      {hrs(m.hours)}
                      {m.jobs > 0 && ` · ${m.jobs} job${m.jobs === 1 ? "" : "s"}`}
                    </td>
                    <td className="py-1 pr-3">
                      {m.bookedUntil ? `${m.bookedUntil} (${days(m.bookedDays)})` : "free"}
                      {m.bookedUntil && m.idleHours > 0 && (
                        <span className="text-stone-500">
                          {" "}
                          · {hrs(m.idleHours)} idle before then
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      {r && (
        <Card title={`Open jobs (${r.jobs.length})`}>
          {r.jobs.length === 0 ? (
            <p className="text-sm text-stone-600">No open jobs: mark a quote won to see it here.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="text-left text-stone-500">
                  <tr>
                    <th className="py-1 pr-3">Quote</th>
                    <th className="py-1 pr-3">Due</th>
                    <th className="py-1 pr-3">Machine work done</th>
                    <th className="py-1 pr-3">Hours</th>
                  </tr>
                </thead>
                <tbody>
                  {r.jobs.map((j) => (
                    <tr key={j.id} className="border-t border-stone-100 align-top">
                      <td className="py-1 pr-3">
                        <Link
                          to="/app/$orgId/quotes/$quoteId"
                          params={{ orgId, quoteId: j.id }}
                          className="text-sky-800 hover:underline"
                        >
                          {j.label}
                        </Link>{" "}
                        <span className="text-stone-500">{j.customer}</span>
                      </td>
                      <td className="py-1 pr-3">{j.dueOn ?? "not set"}</td>
                      <td className="py-1 pr-3">
                        {j.machineWorkDone ? (
                          <span className="text-emerald-800">
                            All {j.opsTotal} operations done: mark it shipped when it ships
                          </span>
                        ) : j.finishOn ? (
                          <>
                            {j.finishOn} {j.late && <Badge tone="red">after the due date</Badge>}
                          </>
                        ) : (
                          <span className="text-amber-800">
                            Can't plan: {j.problems.join("; ")}
                          </span>
                        )}
                      </td>
                      <td className="py-1 pr-3">
                        {hrs(j.hours)}
                        {j.opsDone > 0 && !j.machineWorkDone && (
                          <span className="text-stone-500">
                            {" "}
                            left · {j.opsDone} of {j.opsTotal} ops done
                          </span>
                        )}
                        {j.clockedHours > 0 && !j.machineWorkDone && (
                          <span className="block text-xs text-stone-500">
                            {hrs(j.clockedHours)} clocked off ops under way
                          </span>
                        )}
                        {j.opsOnMachineNow > 0 && !j.machineWorkDone && (
                          <span className="block text-xs text-stone-500">
                            {j.opsOnMachineNow} op{j.opsOnMachineNow === 1 ? "" : "s"} in the
                            machine now (clock running), planned first
                          </span>
                        )}
                        {j.opsPastQuote > 0 && !j.machineWorkDone && (
                          <span className="block text-xs text-amber-800">
                            {j.opsPastQuote} op{j.opsPastQuote === 1 ? "" : "s"} clocked past the
                            quote, not marked done: check the floor
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
    </div>
  );
}

/** On a quote page: when each quantity break's machine work would finish if won today. */
export function LeadTimeCard({
  quote,
  editable,
  onSaved,
}: {
  quote: QuoteDetailDto;
  editable: boolean;
  onSaved: (q: QuoteDetailDto) => void;
}) {
  const orgId = useOrgId();
  const [extraText, setExtraText] = useState("0");
  const extra = /^\d{1,2}$/.test(extraText.trim()) ? Number(extraText.trim()) : null;
  const extraOk = extra !== null && extra <= MAX_EXTRA_DAYS;
  const q = useQuery({
    queryKey: [
      "lead-time",
      orgId,
      quote.id,
      extraOk ? extra : 0,
      JSON.stringify(quote.lines.map((l) => [l.id, l.inputs])),
    ],
    queryFn: () =>
      api<LeadDto>(orgApi(orgId, `/quotes/${quote.id}/lead-time?extra=${extraOk ? extra : 0}`)),
    enabled: quote.lines.length > 0,
  });
  const use = useMutation({
    mutationFn: (text: string) =>
      api<QuoteDetailDto>(orgApi(orgId, `/quotes/${quote.id}`), {
        method: "PATCH",
        body: { leadTimeText: text },
      }),
    onSuccess: onSaved,
  });
  const order = q.data?.order;
  if (quote.lines.length === 0) return null;
  return (
    <Card
      title="Lead time from shop load"
      actions={
        <Link
          to="/app/$orgId/shop-load"
          params={{ orgId }}
          className="text-sm text-sky-800 hover:underline"
        >
          Shop load
        </Link>
      }
    >
      {q.error && <ErrorText error={q.error} />}
      {q.data && (
        <div className="flex flex-col gap-2 text-sm">
          <p className="text-stone-600">
            If won today and run behind the {q.data.openJobs} open job
            {q.data.openJobs === 1 ? "" : "s"}: machine work only, so add finishing, outside
            services and shipping.
          </p>
          {q.data.lines.map((l) => (
            <div key={l.lineId}>
              <div className="font-medium text-stone-800">{l.partNumber}</div>
              <ul className="ml-4 list-disc">
                {l.breaks.map((b) => (
                  <li key={b.quantity}>
                    {b.quantity} pcs:{" "}
                    {b.finishOn
                      ? `done ${b.finishOn} (${b.workingDays} working day${b.workingDays === 1 ? "" : "s"}, ${hrs(b.hours)})${b.text ? `, about ${b.text}` : ""}`
                      : `can't plan: ${b.problems.join("; ")}`}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {order && (
            <div className="mt-2 border-t border-stone-200 pt-2">
              <div className="font-medium text-stone-800">Whole order</div>
              <p className="text-stone-600">
                Every part at its largest break (
                {order.quantities.map((p) => `${p.partNumber} ${p.quantity} pcs`).join(", ")}), run
                together, so parts that share a machine wait for each other. A smaller break can
                only finish sooner.
              </p>
              <Field label="Plus working days for finishing, outside services and shipping">
                <Input
                  inputMode="numeric"
                  value={extraText}
                  onChange={(e) => setExtraText(e.target.value)}
                  aria-invalid={!extraOk}
                  className="w-24"
                />
              </Field>
              {!extraOk && (
                <p className="text-red-700">A whole number of days from 0 to {MAX_EXTRA_DAYS}.</p>
              )}
              {order.text ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span>
                    Machine work done {order.machineDoneOn} ({days(order.machineDays ?? 0)}
                    {order.extraDays > 0
                      ? `), ships about ${order.shipOn} (${days(order.totalDays ?? 0)})`
                      : ")"}
                    : <strong>{order.text}</strong>
                    {order.closedDays.length > 0 && (
                      <span className="text-stone-600">
                        {" "}
                        (skips {order.closedDays.length} day
                        {order.closedDays.length === 1 ? "" : "s"} the shop is closed:{" "}
                        {order.closedDays.join(", ")})
                      </span>
                    )}
                  </span>
                  {editable && extraOk && (
                    <Button
                      variant="secondary"
                      onClick={() => use.mutate(order.text as string)}
                      disabled={use.isPending || quote.leadTimeText === order.text}
                    >
                      {quote.leadTimeText === order.text
                        ? "On the quote"
                        : "Use as the quote's lead time"}
                    </Button>
                  )}
                </div>
              ) : (
                <p>Can&apos;t plan the whole order: {order.problems.join("; ")}</p>
              )}
              <ErrorText error={use.error} />
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/**
 * On a won quote: the job's due date, quantities ordered, operations done and shipped day (shop
 * load reads them).
 */
export function JobCard({ quote }: { quote: QuoteDetailDto }) {
  const orgId = useOrgId();
  const role = useOrg(orgId).data?.role;
  const q = useQuery({
    queryKey: ["job", orgId, quote.id],
    queryFn: () => api<JobDto>(orgApi(orgId, `/quotes/${quote.id}/job`)),
  });
  if (!q.data) return q.error ? <ErrorText error={q.error} /> : null;
  return (
    <>
      <JobForm
        key={JSON.stringify(q.data)}
        quote={quote}
        job={q.data}
        editable={canEstimate(role)}
      />
      <OpTimeCard orgId={orgId} quote={quote} editable={canEstimate(role)} />
    </>
  );
}

function JobForm({
  quote,
  job,
  editable,
}: {
  quote: QuoteDetailDto;
  job: JobDto;
  editable: boolean;
}) {
  const orgId = useOrgId();
  const [due, setDue] = useState(job.dueOn ?? "");
  const [shipped, setShipped] = useState(job.shippedOn ?? "");
  const [qty, setQty] = useState<Record<string, string>>(
    Object.fromEntries(Object.entries(job.quantities).map(([k, v]) => [k, String(v)])),
  );
  const [done, setDone] = useState<Record<string, number>>(job.opsDone);
  const save = useMutation({
    mutationFn: () =>
      api<JobDto>(orgApi(orgId, `/quotes/${quote.id}/job`), {
        method: "PUT",
        body: {
          dueOn: due || null,
          shippedOn: shipped || null,
          quantities: Object.fromEntries(
            Object.entries(qty)
              .filter(([, v]) => v.trim() !== "")
              .map(([k, v]) => [k, Number(v)]),
          ),
          opsDone: Object.fromEntries(Object.entries(done).filter(([, n]) => n > 0)),
        },
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["job", orgId, quote.id] });
      void queryClient.invalidateQueries({ queryKey: ["shop-load", orgId] });
    },
  });
  const multi = quote.lines.filter((l) => l.inputs.quantities.length > 1);
  const withOps = quote.lines.filter((l) => l.inputs.operations.length > 0);
  return (
    <Card title="Job">
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-stone-600">
          Shop load counts this job's operations not yet done until it is marked shipped.
          {multi.length > 0 &&
            " A part quoted at several quantities needs the quantity ordered (unless the customer picked one online)."}
        </p>
        <div className="flex flex-wrap gap-3">
          <Field label="Due">
            <Input
              type="date"
              value={due}
              onChange={(e) => setDue(e.target.value)}
              disabled={!editable}
            />
          </Field>
          <Field label="Shipped">
            <Input
              type="date"
              value={shipped}
              onChange={(e) => setShipped(e.target.value)}
              disabled={!editable}
            />
          </Field>
        </div>
        {multi.map((l) => (
          <Field key={l.id} label={`${l.partNumber}: quantity ordered`}>
            <Input
              className="w-28"
              inputMode="numeric"
              value={qty[l.id] ?? ""}
              onChange={(e) => setQty({ ...qty, [l.id]: e.target.value })}
              disabled={!editable}
            />
          </Field>
        ))}
        {withOps.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-stone-600">
              Operations done, as the traveler signs them off: shop load plans only the rest.
            </p>
            {withOps.map((l) => {
              const ops = l.inputs.operations;
              const n = Math.min(done[l.id] ?? 0, ops.length);
              return (
                <Field key={l.id} label={`${l.partNumber}: operations done`}>
                  <Select
                    className="w-auto"
                    value={n}
                    onChange={(e) => setDone({ ...done, [l.id]: Number(e.target.value) })}
                    disabled={!editable}
                  >
                    <option value={0}>None yet</option>
                    {ops.map((op, i) => (
                      // biome-ignore lint/suspicious/noArrayIndexKey: the option is the position (Op 10, 20, ...), a fixed list
                      <option key={`${l.id}-${i}`} value={i + 1}>
                        {i + 1 === ops.length ? "All, " : "Through "}Op {(i + 1) * 10}
                        {op.label ? ` (${op.label})` : ""}
                      </option>
                    ))}
                  </Select>
                </Field>
              );
            })}
          </div>
        )}
        {editable && (
          <div>
            <Button onClick={() => save.mutate()} disabled={save.isPending}>
              Save job
            </Button>
          </div>
        )}
        {save.error && <ErrorText error={save.error} />}
      </div>
    </Card>
  );
}
