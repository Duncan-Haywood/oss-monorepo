// The job page's link back to the bid it was won from, and that bid's "Compare a revised takeoff"
// on the job itself. When the plans change mid-job, the project manager is on the job, not on the
// estimate: the takeoff plan kept on the estimate re-runs here (or a revised material list is
// chosen), and the priced difference is posted as a pending change order on this job's schedule of
// values, the same one the won estimate's page posts (src/shared/takeoff-revision.ts).
//
// The job does not store its estimate; the estimates list does (EstimateSummaryDto.projectId, set
// when a bid is marked won). A company without estimates, or a member the list is refused to, sees
// nothing here.
import type { EstimateDetailDto, EstimateListDto, ProjectDetailDto } from "@shared/api/types";
import type { EstimateRates } from "@shared/estimate";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { api, orgPath, projectPath } from "../lib/api";
import { ErrorText } from "./error";
import { type RevisionChangeOrder, TakeoffRevisionPanel } from "./takeoff-revision";

/** The won estimate this job came from, or null (none, or the list could not be read). */
export function wonEstimateFor(list: EstimateListDto | undefined, projectId: string) {
  return list?.items.find((e) => e.status === "won" && e.projectId === projectId) ?? null;
}

export function JobTakeoffRevision(props: {
  orgId: string;
  job: ProjectDetailDto;
  /** The job after the change order is posted (the page's own query data). */
  onSaved: (d: ProjectDetailDto) => void;
}) {
  const { orgId, job, onSaved } = props;
  const list = useQuery({
    queryKey: ["estimates", orgId],
    queryFn: () => api<EstimateListDto>(orgPath(orgId, "/estimates")),
    retry: false,
  });
  const from = wonEstimateFor(list.data, job.id);
  const detail = useQuery({
    queryKey: ["estimate", orgId, from?.id ?? ""],
    queryFn: () => api<EstimateDetailDto>(orgPath(orgId, `/estimates/${from?.id ?? ""}`)),
    enabled: from !== null,
  });
  const co = useMutation({
    mutationFn: (c: RevisionChangeOrder) =>
      api<ProjectDetailDto>(projectPath(orgId, job.id, "/change-orders"), {
        method: "POST",
        body: { number: c.number, description: c.description, items: c.items },
      }),
    onSuccess: onSaved,
  });

  if (!from) return null;
  const e = detail.data;
  const rates: EstimateRates | null = e
    ? { markupBps: e.markupBps, materialTaxBps: e.materialTaxBps }
    : null;
  return (
    <div className="mt-3 space-y-2 border-t border-slate-200 pt-3">
      <p className="text-sm text-slate-600">
        Won from{" "}
        <Link
          to="/orgs/$orgId/estimates/$estimateId"
          params={{ orgId, estimateId: from.id }}
          className="underline"
        >
          {from.label}
        </Link>
        . Plans changed? Re-run its takeoff here and post the priced difference as a pending change
        order on this job.
      </p>
      {e && rates && (
        <TakeoffRevisionPanel
          label={e.label}
          bidLines={e.lines}
          rates={rates}
          alternates={e.alternates}
          planPath={orgPath(orgId, `/estimates/${e.id}/takeoff-plan`)}
          won={{
            accepted: e.acceptedAlternates,
            sov: job.sovLines,
            changeOrderNumbers: job.changeOrders.map((c) => c.number),
            onChangeOrder: (c) => co.mutate(c),
            pending: co.isPending,
            created: co.isSuccess,
          }}
        />
      )}
      <ErrorText error={detail.error ?? co.error} />
    </div>
  );
}
