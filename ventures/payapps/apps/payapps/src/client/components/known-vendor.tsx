// The company's own spelling of a typed sub or supplier on the job-cost page: the vendor boxes
// suggest the names already on its jobs (JobCostDto.knownVendors), and a typed spelling of one of
// them ("abc supply, inc." for "ABC Supply") is offered the company's spelling with one click, so a
// commitment or cost typed by hand keys to the same company as the rest (the lower-tier waivers,
// the certificate gaps and the job-cost totals all group by the commitment's vendor). Nothing is
// rewritten without the click: a person typing a name may mean it. The pay application's lower-tier
// waiver list and the subs' certificates page use the same hint (known-vendor-waivers): the waiver
// rows match parties on `lowerTierPartyKey`, which keeps "Inc." and "Co", so "ABC Supply Inc" typed
// there did not match the "ABC Supply" purchase order: the order stayed offered as a party still to
// add, and an address saved under one spelling was not found under the other.
import { knownSpelling } from "@shared/estimate";

export const KNOWN_VENDORS_LIST = "job-cost-known-vendors";

/** The suggestions list the vendor boxes point at (`list={KNOWN_VENDORS_LIST}`); none when empty. */
export function KnownVendorsList({
  names,
  id = KNOWN_VENDORS_LIST,
}: {
  names: readonly string[];
  id?: string;
}) {
  if (names.length === 0) return null;
  return (
    <datalist id={id}>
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
  where = "On your jobs",
}: {
  typed: string;
  known: readonly string[];
  onUse: (name: string) => void;
  /** The hint's lead-in, naming where the company's spelling comes from. */
  where?: string;
}) {
  const as = knownSpelling(typed, known);
  if (!as) return null;
  return (
    <span className="mt-1 block text-xs text-slate-500">
      {where} as {as}.{" "}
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
