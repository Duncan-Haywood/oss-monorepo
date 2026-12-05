import { formatHours, parseHours } from "@shared/certified-payroll";
import { useEffect, useState } from "react";

/**
 * Hours typed as "8" or "8.5", held as hundredths of an hour (at most `max`, 24 hours by default).
 * It keeps the text as typed, so "7." on the way to "7.5" is not re-formatted to "7" mid-entry.
 */
export function HoursCell(props: {
  value: number;
  onChange: (h: number) => void;
  label: string;
  /** Largest value accepted, in hundredths (2400 = one day; pass more for a weekly total). */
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
      className={`input ${props.className ?? "w-12"} px-1 text-right ${bad ? "border-red-500" : ""}`}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const h = parseHours(e.target.value);
        if (h !== null && h <= max) props.onChange(h);
      }}
    />
  );
}
