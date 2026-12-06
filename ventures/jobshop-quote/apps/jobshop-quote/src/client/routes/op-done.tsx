// The page a job traveler's QR code opens on a phone (/app/:orgId/quotes/:quoteId/op/:lineId/:n):
// one tap records the part done through that operation, so shop load stops booking machine time
// for it (PUT /quotes/:id/job/ops-done, the rest of the job left as saved). Signed out, the org
// layout sends the phone to sign in and back here.
import type { QuoteDetailDto, RateCardDto } from "@shared/api";
import { quoteLabel } from "@shared/quote-label";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link, useParams } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { OpClock } from "../components/op-time";
import { Button, Card, ErrorText } from "../components/ui";
import { api, orgApi, queryClient } from "../lib/api";
import { canEstimate, useOrg, useOrgId } from "./layout";

interface JobDto {
  dueOn: string | null;
  quantities: Record<string, number>;
  shippedOn: string | null;
  opsDone: Record<string, number>;
}

const opNo = (n: number) => `Op ${n * 10}`;

export function OpDonePage() {
  const orgId = useOrgId();
  const { quoteId, lineId, n } = useParams({ strict: false }) as {
    quoteId: string;
    lineId: string;
    n: string;
  };
  const target = /^[1-9]\d?$/.test(n) ? Number(n) : null;
  const role = useOrg(orgId).data?.role;
  const quote = useQuery({
    queryKey: ["quote", orgId, quoteId],
    queryFn: () => api<QuoteDetailDto>(orgApi(orgId, `/quotes/${quoteId}`)),
  });
  const job = useQuery({
    queryKey: ["job", orgId, quoteId],
    queryFn: () => api<JobDto>(orgApi(orgId, `/quotes/${quoteId}/job`)),
    enabled: quote.data?.status === "won",
  });
  const card = useQuery({
    queryKey: ["rate-card", orgId],
    queryFn: () => api<RateCardDto>(orgApi(orgId, "/rate-card")),
  });
  const save = useMutation({
    mutationFn: (opsDone: number) =>
      api<JobDto>(orgApi(orgId, `/quotes/${quoteId}/job/ops-done`), {
        method: "PUT",
        body: { lineId, opsDone },
      }),
    onSuccess: (d) => {
      queryClient.setQueryData(["job", orgId, quoteId], d);
      void queryClient.invalidateQueries({ queryKey: ["shop-load", orgId] });
    },
  });

  const back = (
    <Link
      className="text-sm text-sky-800 underline"
      to="/app/$orgId/quotes/$quoteId"
      params={{ orgId, quoteId }}
    >
      Open the quote
    </Link>
  );
  const shell = (body: ReactNode) => (
    <div className="mx-auto flex max-w-md flex-col gap-3">
      <Card title="Operation done">{body}</Card>
      {back}
    </div>
  );
  if (quote.error) return shell(<ErrorText error={quote.error} />);
  const q = quote.data;
  if (!q) return null;
  const line = q.lines.find((l) => l.id === lineId);
  if (!line) return shell(<p className="text-sm">This part is not on the quote any more.</p>);
  if (q.status !== "won")
    return shell(<p className="text-sm">Operations are recorded on a won quote.</p>);
  const ops = line.inputs.operations;
  if (target === null || target > ops.length)
    return shell(
      <p className="text-sm">
        This code names an operation the part&apos;s estimate does not have ({ops.length} operation
        {ops.length === 1 ? "" : "s"}). Reprint the traveler.
      </p>,
    );
  if (job.error) return shell(<ErrorText error={job.error} />);
  if (!job.data) return null;
  const done = Math.min(job.data.opsDone[lineId] ?? 0, ops.length);
  const machine = (id: string) => card.data?.machines.find((m) => m.id === id)?.name ?? "";
  const editable = canEstimate(role);
  const op = ops[target - 1];

  return shell(
    <div className="flex flex-col gap-3 text-sm">
      <p className="text-stone-600">
        {q.workOrderNumber ? `WO ${q.workOrderNumber} · ` : ""}
        {quoteLabel(q.quoteNumber, q.revNumber)} · {q.customerCompany}
        {q.poNumber ? ` · PO ${q.poNumber}` : ""}
        {job.data.shippedOn ? ` · shipped ${job.data.shippedOn}` : ""}
      </p>
      <p className="text-lg font-semibold text-stone-900">
        {line.partNumber}
        {line.revision ? ` Rev ${line.revision}` : ""}: {opNo(target)}
        {op?.label ? ` (${op.label})` : ""}
      </p>
      <ol className="flex flex-col gap-1">
        {ops.map((o, i) => (
          <li
            // biome-ignore lint/suspicious/noArrayIndexKey: the position is the operation (Op 10, 20, ...)
            key={i}
            className={i + 1 === target ? "font-semibold" : "text-stone-700"}
          >
            {i < done ? "✓ " : "○ "}
            {opNo(i + 1)} {machine(o.machineId)}
            {o.label ? `: ${o.label}` : ""}
          </li>
        ))}
      </ol>
      <p>
        {done === 0
          ? "No operation recorded done yet."
          : done === ops.length
            ? `All ${ops.length} operations recorded done.`
            : `Recorded done through ${opNo(done)}.`}
      </p>
      {!editable ? (
        <p className="text-stone-600">
          Your role reads the job only: an estimator, admin or owner records operations.
        </p>
      ) : done < target ? (
        <Button
          className="py-3 text-base"
          onClick={() => save.mutate(target)}
          disabled={save.isPending}
        >
          Mark done through {opNo(target)}
        </Button>
      ) : (
        <div className="flex flex-col gap-2">
          {done > target && (
            <Button
              variant="secondary"
              onClick={() => save.mutate(target)}
              disabled={save.isPending}
            >
              Set back to done through {opNo(target)}
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => save.mutate(target - 1)}
            disabled={save.isPending}
          >
            {target === 1
              ? `Undo: ${opNo(1)} not done`
              : `Undo: back to through ${opNo(target - 1)}`}
          </Button>
        </div>
      )}
      {save.isSuccess && (
        <p className="text-green-800">Saved. Shop load plans only what is left.</p>
      )}
      {save.error && <ErrorText error={save.error} />}
      <OpClock orgId={orgId} quoteId={quoteId} lineId={lineId} op={target} editable={editable} />
    </div>,
  );
}
