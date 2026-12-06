// A lower-tier sub's insurance gap (and a missing W-9 or lapsed license), warned where the
// contractor is about to record or pay that sub: its subcontract and the "Add cost" form on the
// job-cost page, and each QuickBooks bill, check or card line from it under "Costs from QuickBooks".
import type { JobCostDto } from "@shared/api/types";
import { gapsForVendor, payWarningText } from "@shared/sub-certificates";
import { subDocumentGapsForVendor, subDocumentWarningText } from "@shared/sub-documents";

/**
 * A lower-tier sub's insurance gap (and a missing W-9 or lapsed license), shown on its subcontract and before a cost is entered for it,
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
  const docs = subDocumentWarningText(subDocumentGapsForVendor(d.subDocumentGaps ?? [], vendor));
  if (!text && !docs) return null;
  const org = /^\/api(\/orgs\/[^/]+)\//.exec(base)?.[1];
  return (
    <>
      {[text, docs].map(
        (t) =>
          t && (
            <span key={t} role="note" className="block text-xs text-amber-800">
              {t}
              {org && (
                <>
                  {" "}
                  <a
                    href={`${org}/sub-insurance${t === text ? "" : "#sub-documents"}`}
                    className="underline"
                  >
                    {t === text ? "Subs' insurance" : "Subs' W-9s and licenses"}
                  </a>
                </>
              )}
            </span>
          ),
      )}
    </>
  );
}
