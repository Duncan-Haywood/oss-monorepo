// The property's state as a picker (src/shared/us-states.ts), on the new-job form and the job
// page's lien panel. The value is the two-letter code the API takes; "" means not set.
import { stateOptionGroups } from "@shared/us-states";

export function StateSelect({
  id,
  value,
  onChange,
  saved,
  className = "input",
  ariaLabel,
}: {
  id?: string;
  value: string;
  onChange: (code: string) => void;
  /** The job's saved code, kept as an option even when it is not a state on the list. */
  saved?: string | null;
  className?: string;
  ariaLabel: string;
}) {
  const groups = stateOptionGroups(saved ?? value);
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
      <optgroup label="Lien deadline counted">
        {groups.counted.map((s) => (
          <option key={s.code} value={s.code}>
            {s.name} ({s.code})
          </option>
        ))}
      </optgroup>
      <optgroup label="No lien deadline in PayApps yet">
        {groups.other.map((s) => (
          <option key={s.code} value={s.code}>
            {s.name} ({s.code})
          </option>
        ))}
      </optgroup>
    </select>
  );
}
