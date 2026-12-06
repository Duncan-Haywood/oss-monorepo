// Clocked cycle times into a saved routing (src/shared/routing-clocked.ts). On the won quote, under
// "Time on the floor": for each line built from a saved routing, what the time clock would change in
// that routing, and a button to save it, so the next part of the family starts from what the floor
// really ran rather than from the routing's first guess.

import type { RoutingClockedDto, RoutingClockedItem } from "@shared/routing-clocked";
import type { RoutingDto } from "@shared/routings";
import { useMutation, useQuery } from "@tanstack/react-query";
import { api, orgApi, queryClient } from "../lib/api";
import { Button, Card, ErrorText } from "./ui";

const opNo = (n: number) => `Op ${n * 10}`;
const minText = (n: number | null) => (n === null ? "not entered" : `${n} min`);

export function RoutingClockedCard({
  orgId,
  quoteId,
  editable,
}: {
  orgId: string;
  quoteId: string;
  editable: boolean;
}) {
  const key = ["routing-clocked", orgId, quoteId];
  const q = useQuery({
    queryKey: key,
    queryFn: () => api<RoutingClockedDto>(orgApi(orgId, `/quotes/${quoteId}/job/routing-clocked`)),
  });
  const save = useMutation({
    mutationFn: (i: RoutingClockedItem) =>
      api<RoutingDto>(orgApi(orgId, `/quotes/${quoteId}/job/routing-clocked`), {
        method: "POST",
        body: { lineId: i.lineId, routingId: i.routingId, ifUpdatedAt: i.routingUpdatedAt },
      }),
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: key });
      queryClient.invalidateQueries({ queryKey: ["routings", orgId] });
    },
  });
  if (q.error) return <ErrorText error={q.error} />;
  const items = q.data?.items ?? [];
  if (items.length === 0) return null;
  return (
    <Card title="Update the saved routings">
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-stone-600">
          Parts on this job were built from a saved routing. Saving puts each finished, clocked
          operation's cycle time (clocked minutes less the quoted setup, over the parts started)
          into the routing, so the next part of the family starts from it. Setups stay as they are.
        </p>
        {items.map((i) => (
          <div key={`${i.lineId}-${i.routingId}`} className="rounded border border-stone-200 p-3">
            <p className="font-semibold text-stone-900">
              {i.partNumber}: routing "{i.routingName}"
            </p>
            <ul className="mt-1 flex flex-col gap-0.5">
              {i.rows.map((r) => (
                <li key={r.op} className={r.skip ? "text-stone-500" : "text-stone-900"}>
                  {opNo(r.op)}
                  {r.label ? ` ${r.label}` : ""}:{" "}
                  {r.skip
                    ? `keeps ${minText(r.routingCycle)} a part (${r.reason})`
                    : `${minText(r.routingCycle)} → ${r.clockedCycle} min a part (clocked as job Op ${(r.lineOp ?? 0) * 10})`}
                </li>
              ))}
            </ul>
            {i.changes > 0 && editable ? (
              <Button
                className="mt-2"
                variant="secondary"
                onClick={() => save.mutate(i)}
                disabled={save.isPending}
              >
                Save {i.changes} clocked cycle time{i.changes === 1 ? "" : "s"} to "{i.routingName}"
              </Button>
            ) : i.changes === 0 ? (
              <p className="mt-1 text-stone-600">Nothing to save from this job yet.</p>
            ) : null}
          </div>
        ))}
        {save.error && <ErrorText error={save.error} />}
      </div>
    </Card>
  );
}
