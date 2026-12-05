// The property's state as a picker (src/shared/us-states.ts), on the new-job form and the job
// page's lien panel, and in the waiver and notice panels, which lead with the states they cover
// (`lead`). The value is the two-letter code the API takes; "" means not set.
import { stateOptionGroups, stateOptionGroupsLedBy } from "@shared/us-states";

/** A panel's own grouping: the states it covers first, under `label`, then the rest under `otherLabel`. */
export interface StateLead {
  codes: readonly string[];
  label: string;
  otherLabel: string;
}

export function StateSelect({
  id,
  value,
  onChange,
  saved,
  className = "input",
  ariaLabel,
  lead,
}: {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  /** The job's saved code, kept as an option even when it is not a state on the list. */
  saved?: string | null;
  className?: string;
  ariaLabel: string;
  /** Lead with these states instead of the lien-deadline ones (the waiver and notice panels). */
  lead?: StateLead;
}) {
  const groups = lead
    ? stateOptionGroupsLedBy(lead.codes, saved ?? value)
    : stateOptionGroups(saved ?? value);
  const label = lead?.label ?? "Lien deadline counted";
  const otherLabel = lead?.otherLabel ?? "No lien deadline in PayApps yet";
  return (
    <select
      id={id}
      className={className}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={ariaLabel}
    >
      <option value="">Not set</option>
      {groups.saved && <option value={groups.saved.code}>{groups.saved.name}</option>}
      <optgroup label={label}>
        {groups.counted.map((s) => (
          <option key={s.code} value={s.code}>
            {s.name} ({s.code})
          </option>
        ))}
      </optgroup>
      <optgroup label={otherLabel}>
        {groups.other.map((s) => (
          <option key={s.code} value={s.code}>
            {s.name} ({s.code})
          </option>
        ))}
      </optgroup>
    </select>
  );
}
