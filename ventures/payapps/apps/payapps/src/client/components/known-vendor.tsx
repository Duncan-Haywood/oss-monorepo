// The company's own spelling of a typed sub or supplier on the job-cost page: the vendor boxes
// suggest the names already on its jobs (JobCostDto.knownVendors), and a typed spelling of one of
// them ("abc supply, inc." for "ABC Supply") is offered the company's spelling with one click, so a
// commitment or cost typed by hand keys to the same company as the rest (the lower-tier waivers,
// the certificate gaps and the job-cost totals all group by the commitment's vendor). Nothing is
// rewritten without the click: a person typing a name may mean it.
import { knownSpelling } from "@shared/estimate";

export const KNOWN_VENDORS_LIST = "job-cost-known-vendors";

/** The suggestions list the vendor boxes point at (`list={KNOWN_VENDORS_LIST}`); none when empty. */
export function KnownVendorsList({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null;
  return (
    <datalist id={KNOWN_VENDORS_LIST}>
      {names.map((n) => (
        <option key={n} value={n} />
      ))}
    </datalist>
  );
}

/** "On your jobs as ABC Supply. Use that name" under a box whose typed name is another spelling. */
export function KnownVendorHint({
  typed,
  known,
  onUse,
}: {
  typed: string;
  known: readonly string[];
  onUse: (name: string) => void;
}) {
  const as = knownSpelling(typed, known);
  if (!as) return null;
  return (
    <span className="mt-1 block text-xs text-slate-500">
      On your jobs as {as}.{" "}
      <button
        type="button"
        className="underline"
        aria-label={`Use ${as}`}
        onClick={() => onUse(as)}
      >
        Use that name
      </button>
    </span>
  );
}
