// The fifty states and the District of Columbia, for the property-state pickers (the new-job form
// and the job page's lien panel). Before 2026-12-01 both asked a two-letter box, so a sub had to
// know Maryland is MD and Maine ME; a typo like "GE" passed the regex and silently turned the lien
// deadline off. The picker lists the states whose lien deadline PayApps counts first, so the user
// can see before saving whether the job will get a deadline.
import { isLienDeadlineState } from "./lien-deadline-states";

export const US_STATES: readonly { code: string; name: string }[] = [
  { code: "AL", name: "Alabama" },
  { code: "AK", name: "Alaska" },
  { code: "AZ", name: "Arizona" },
  { code: "AR", name: "Arkansas" },
  { code: "CA", name: "California" },
  { code: "CO", name: "Colorado" },
  { code: "CT", name: "Connecticut" },
  { code: "DE", name: "Delaware" },
  { code: "DC", name: "District of Columbia" },
  { code: "FL", name: "Florida" },
  { code: "GA", name: "Georgia" },
  { code: "HI", name: "Hawaii" },
  { code: "ID", name: "Idaho" },
  { code: "IL", name: "Illinois" },
  { code: "IN", name: "Indiana" },
  { code: "IA", name: "Iowa" },
  { code: "KS", name: "Kansas" },
  { code: "KY", name: "Kentucky" },
  { code: "LA", name: "Louisiana" },
  { code: "ME", name: "Maine" },
  { code: "MD", name: "Maryland" },
  { code: "MA", name: "Massachusetts" },
  { code: "MI", name: "Michigan" },
  { code: "MN", name: "Minnesota" },
  { code: "MS", name: "Mississippi" },
  { code: "MO", name: "Missouri" },
  { code: "MT", name: "Montana" },
  { code: "NE", name: "Nebraska" },
  { code: "NV", name: "Nevada" },
  { code: "NH", name: "New Hampshire" },
  { code: "NJ", name: "New Jersey" },
  { code: "NM", name: "New Mexico" },
  { code: "NY", name: "New York" },
  { code: "NC", name: "North Carolina" },
  { code: "ND", name: "North Dakota" },
  { code: "OH", name: "Ohio" },
  { code: "OK", name: "Oklahoma" },
  { code: "OR", name: "Oregon" },
  { code: "PA", name: "Pennsylvania" },
  { code: "RI", name: "Rhode Island" },
  { code: "SC", name: "South Carolina" },
  { code: "SD", name: "South Dakota" },
  { code: "TN", name: "Tennessee" },
  { code: "TX", name: "Texas" },
  { code: "UT", name: "Utah" },
  { code: "VT", name: "Vermont" },
  { code: "VA", name: "Virginia" },
  { code: "WA", name: "Washington" },
  { code: "WV", name: "West Virginia" },
  { code: "WI", name: "Wisconsin" },
  { code: "WY", name: "Wyoming" },
];

export interface StateOptionGroups {
  /** States whose private-job lien deadline PayApps counts (src/shared/lien-deadline.ts). */
  counted: { code: string; name: string }[];
  /** Every other state: the job is saved and its forms filled, but no lien deadline is shown. */
  other: { code: string; name: string }[];
  /**
   * A saved code that is not a state on the list (an old typo, or a territory saved through the
   * API), kept as an option so opening the picker never clears it silently.
   */
  saved: { code: string; name: string } | null;
}

/** The picker's option groups, alphabetical by name; `current` is the job's saved code, if any. */
export function stateOptionGroups(current?: string | null): StateOptionGroups {
  const counted = US_STATES.filter((s) => isLienDeadlineState(s.code));
  const other = US_STATES.filter((s) => !isLienDeadlineState(s.code));
  const code = (current ?? "").trim().toUpperCase();
  const known = US_STATES.some((s) => s.code === code);
  return {
    counted,
    other,
    saved: code && !known ? { code, name: `${code} (as saved)` } : null,
  };
}

/**
 * Option groups led by `codes` (the states a panel covers) instead of the lien-deadline states:
 * the waiver panel leads with the states whose statutory waiver text is encoded, the notice panel
 * with those whose preliminary notice is. Unknown codes in `codes` are ignored.
 */
export function stateOptionGroupsLedBy(
  codes: readonly string[],
  current?: string | null,
): StateOptionGroups {
  const lead = new Set(codes.map((c) => c.trim().toUpperCase()));
  const base = stateOptionGroups(current);
  return {
    counted: US_STATES.filter((s) => lead.has(s.code)),
    other: US_STATES.filter((s) => !lead.has(s.code)),
    saved: base.saved,
  };
}

/** "GA" -> "Georgia"; an unknown code comes back as given. */
export function stateName(code: string): string {
  return US_STATES.find((s) => s.code === code.toUpperCase())?.name ?? code;
}
