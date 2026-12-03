import { formatHours, parseHours } from "@shared/certified-payroll";
import { useEffect, useState } from "react";

/**
 * Hours typed as "8" or "8.5", held as hundredths of an hour (at most `max`, default 24 hours).
 * The typed text is kept while it parses to the value, so "8." stays on screen on the way to "8.5";
 * an input whose value is formatHours(parsed) snaps "8." back to "8" and decimals cannot be typed.
 */
export function HoursCell(props: {
  value: number;
  onChange: (h: number) => void;
  label: string;
  /** Most hundredths accepted: 2400 for one day (the default); a week's total can be more. */
  max?: number;
  className?: string;
}) {
  const max = props.max ?? 2400;
  const [text, setText] = useState(props.value ? formatHours(props.value) : "");
  useEffect(() => {
    setText((t) =>
      parseHours(t) === props.value ? t : props.value ? formatHours(props.value) : "",
    );
  }, [props.value]);
  const bad = parseHours(text) === null || (parseHours(text) ?? 0) > max;
  return (
    <input
      aria-label={props.label}
      inputMode="decimal"
      className={`input ${props.className ?? "w-12 px-1 text-right"} ${bad ? "border-red-500" : ""}`}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const h = parseHours(e.target.value);
        if (h !== null && h <= max) props.onChange(h);
      }}
    />
  );
}
