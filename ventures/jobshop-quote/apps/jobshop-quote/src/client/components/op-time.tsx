// Time clock per operation (src/shared/op-time.ts). `OpClock` is the start/stop button on the
// traveler's QR code page; `OpTimeCard` sets each operation's clocked time beside its quoted time
// on the won quote, so the estimator sees which cycle times to correct on the next quote.
import type { QuoteDetailDto } from "@shared/api";
import {
  hoursText,
  LONG_RUNNING_HOURS,
  type OpTimeEntry,
  type OpTimeSummary,
} from "@shared/op-time";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { api, orgApi, queryClient } from "../lib/api";
import { Button, Card, ErrorText } from "./ui";

export interface OpTimeDto {
  now: number;
  entries: OpTimeEntry[];
  summary: OpTimeSummary;
  myRunning: {
    id: string;
    quoteId: string;
    lineId: string;
    op: number;
    startedAt: number;
    thisJob: boolean;
  } | null;
}

const opNo = (n: number) => `Op ${n * 10}`;
const timeOfDay = (ms: number) =>
  new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
const dayAndTime = (ms: number) =>
  new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

function useOpTime(orgId: string, quoteId: string, enabled = true) {
  return useQuery({
    queryKey: ["op-time", orgId, quoteId],
    queryFn: () => api<OpTimeDto>(orgApi(orgId, `/quotes/${quoteId}/job/op-time`)),
    enabled,
  });
}

/** Re-renders once a minute so a running clock's minutes count up on screen. */
function useMinuteTick() {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), 60_000);
    return () => clearInterval(t);
  }, []);
}

/** The clock for one operation, on the QR code page. */
export function OpClock({
  orgId,
  quoteId,
  lineId,
  op,
  editable,
}: {
  orgId: string;
  quoteId: string;
  lineId: string;
  op: number;
  editable: boolean;
}) {
  useMinuteTick();
  const time = useOpTime(orgId, quoteId);
  const clock = useMutation({
    mutationFn: (action: "start" | "stop") =>
      api<OpTimeDto>(orgApi(orgId, `/quotes/${quoteId}/job/op-time`), {
        method: "POST",
        body: { lineId, op, action },
      }),
    onSuccess: (d) => {
      queryClient.setQueryData(["op-time", orgId, quoteId], d);
    },
  });
  if (time.error) return <ErrorText error={time.error} />;
  const d = time.data;
  if (!d) return null;
  const row = d.summary.rows.find((r) => r.lineId === lineId && r.op === op);
  const mine = d.myRunning;
  const mineHere = mine?.thisJob && mine.lineId === lineId && mine.op === op;
  const elapsed = mineHere ? (Date.now() - mine.startedAt) / 60_000 : 0;
  return (
    <div className="flex flex-col gap-2 rounded border border-stone-200 p-3">
      <p className="font-semibold text-stone-900">Time on {opNo(op)}</p>
      {row && (
        <p className="text-stone-700">
          Clocked {hoursText(row.actualMinutes)}
          {row.quotedMinutes !== null ? ` of ${hoursText(row.quotedMinutes)} quoted` : ""}
          {row.overPercent !== null && row.overPercent !== 0
            ? ` (${row.overPercent > 0 ? "+" : ""}${row.overPercent}%)`
            : ""}
          {row.running > 0 ? ` · ${row.running} clock${row.running === 1 ? "" : "s"} running` : ""}
        </p>
      )}
      {!editable ? (
        <p className="text-stone-600">Your role reads the job only.</p>
      ) : mineHere ? (
        <>
          <p className="text-green-800">
            Your clock is running since {timeOfDay(mine.startedAt)} ({hoursText(elapsed)}).
          </p>
          <Button
            className="py-3 text-base"
            variant="danger"
            onClick={() => clock.mutate("stop")}
            disabled={clock.isPending}
          >
            Stop the clock on {opNo(op)}
          </Button>
        </>
      ) : (
        <>
          {mine && (
            <p className="text-amber-800">
              Your clock is running on {mine.thisJob ? "" : "another job's "}
              {opNo(mine.op)} since {timeOfDay(mine.startedAt)}: starting here stops it.
            </p>
          )}
          <Button
            className="py-3 text-base"
            variant="secondary"
            onClick={() => clock.mutate("start")}
            disabled={clock.isPending}
          >
            Start the clock on {opNo(op)}
          </Button>
        </>
      )}
      {clock.error && <ErrorText error={clock.error} />}
    </div>
  );
}

/** Quoted against clocked time per operation, on the won quote. */
export function OpTimeCard({
  orgId,
  quote,
  editable,
}: {
  orgId: string;
  quote: QuoteDetailDto;
  editable: boolean;
}) {
  useMinuteTick();
  const time = useOpTime(orgId, quote.id);
  const remove = useMutation({
    mutationFn: (entryId: string) =>
      api<OpTimeDto>(orgApi(orgId, `/quotes/${quote.id}/job/op-time/${entryId}`), {
        method: "DELETE",
      }),
    onSuccess: (d) => queryClient.setQueryData(["op-time", orgId, quote.id], d),
  });
  if (time.error) return <ErrorText error={time.error} />;
  const d = time.data;
  if (!d || d.summary.rows.length === 0) return null;
  const s = d.summary;
  const part = (lineId: string) =>
    quote.lines.find((l) => l.id === lineId)?.partNumber ?? "(no longer on the quote)";
  return (
    <Card title="Time on the floor">
      <div className="flex flex-col gap-2 text-sm">
        <p className="text-stone-600">
          Each operation's clocked time beside the time this quote planned (setup + cycle × parts
          started). The floor starts and stops the clock from the traveler's QR code page.
        </p>
        {d.entries.length === 0 ? (
          <p>No time clocked on this job yet.</p>
        ) : (
          <p>
            {s.overPercent === null
              ? `Clocked ${hoursText(s.actualMinutes)}.`
              : `Operations clocked so far took ${hoursText(s.actualMinutes)} against ${hoursText(s.quotedMinutes)} quoted (${s.overPercent > 0 ? "+" : ""}${s.overPercent}%).`}
          </p>
        )}
        {s.longRunning > 0 && (
          <p className="text-amber-800">
            {s.longRunning} clock{s.longRunning === 1 ? "" : "s"} running over {LONG_RUNNING_HOURS}{" "}
            hours: probably left on. Delete the stretch below and have it clocked again.
          </p>
        )}
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-stone-500">
              <tr>
                <th className="py-1 pr-3">Part</th>
                <th className="py-1 pr-3">Operation</th>
                <th className="py-1 pr-3 text-right">Quoted</th>
                <th className="py-1 pr-3 text-right">Clocked</th>
                <th className="py-1 text-right">Over</th>
              </tr>
            </thead>
            <tbody>
              {s.rows.map((r) => (
                <tr key={`${r.lineId}-${r.op}`} className="border-t border-stone-100">
                  <td className="py-1 pr-3">{r.partNumber}</td>
                  <td className="py-1 pr-3">
                    {opNo(r.op)}
                    {r.label ? ` ${r.label}` : ""}
                    {r.running > 0 ? " · running" : ""}
                  </td>
                  <td className="py-1 pr-3 text-right">
                    {r.quotedMinutes === null ? "—" : hoursText(r.quotedMinutes)}
                  </td>
                  <td className="py-1 pr-3 text-right">
                    {r.entries === 0 ? "—" : hoursText(r.actualMinutes)}
                  </td>
                  <td
                    className={`py-1 text-right ${r.overPercent !== null && r.overPercent > 10 ? "text-red-800" : ""}`}
                  >
                    {r.overPercent === null
                      ? ""
                      : `${r.overPercent > 0 ? "+" : ""}${r.overPercent}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {s.orphanEntries > 0 && (
          <p className="text-stone-600">
            {s.orphanEntries} stretch{s.orphanEntries === 1 ? "" : "es"} clocked on an operation the
            estimate no longer has (listed below, left out of the table).
          </p>
        )}
        {d.entries.length > 0 && (
          <details>
            <summary className="cursor-pointer text-stone-700">
              Clocked stretches ({d.entries.length})
            </summary>
            <ul className="mt-1 flex flex-col gap-1">
              {d.entries.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center gap-2">
                  <span>
                    {part(e.lineId)} {opNo(e.op)} · {e.userName ?? "former member"} ·{" "}
                    {dayAndTime(e.startedAt)} to {e.endedAt === null ? "now" : timeOfDay(e.endedAt)}{" "}
                    · {hoursText(Math.max(0, (e.endedAt ?? Date.now()) - e.startedAt) / 60_000)}
                  </span>
                  {editable && (
                    <Button
                      variant="ghost"
                      onClick={() => remove.mutate(e.id)}
                      disabled={remove.isPending}
                    >
                      Delete
                    </Button>
                  )}
                </li>
              ))}
            </ul>
          </details>
        )}
        {remove.error && <ErrorText error={remove.error} />}
      </div>
    </Card>
  );
}
