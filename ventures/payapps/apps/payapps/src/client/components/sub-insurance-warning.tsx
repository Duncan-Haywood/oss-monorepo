// A lower-tier sub's insurance gap, warned where the contractor is about to record or pay that
// sub: its subcontract and the "Add cost" form on the job-cost page, and each QuickBooks bill,
// check or card line from it under "Costs from QuickBooks".
import type { JobCostDto } from "@shared/api/types";
import { gapsForVendor, payWarningText } from "@shared/sub-certificates";

/**
 * A lower-tier sub's insurance gap, shown on its subcontract and before a cost is entered for it,
 * with a link to the subs' insurance page where the renewal is recorded and requested.
 */
export function SubInsuranceWarning({
  d,
  base,
  vendor,
}: {
  d: JobCostDto;
  /** The job-cost API path ("/api/orgs/{orgId}/projects/..."), which names the company. */
  base: string;
  vendor: string;
}) {
  const text = payWarningText(gapsForVendor(d.subInsuranceGaps ?? [], vendor));
  if (!text) return null;
  const org = /^\/api(\/orgs\/[^/]+)\//.exec(base)?.[1];
  return (
    <span role="note" className="block text-xs text-amber-800">
      {text}
      {org && (
        <>
          {" "}
          <a href={`${org}/sub-insurance`} className="underline">
            Subs' insurance
          </a>
        </>
      )}
    </span>
  );
}
