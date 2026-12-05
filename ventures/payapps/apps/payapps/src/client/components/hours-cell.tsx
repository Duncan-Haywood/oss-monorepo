import { formatHours, parseHours } from "@shared/certified-payroll";
import { useEffect, useState } from "react";

/**
 * Hours typed as "8", "8.5" or ".5", held as hundredths of an hour (at most `max`, default 24).
 * Keeps the typed text while it is part-way ("7."), so the decimal point is not eaten: an input
 * whose value is formatHours(the parsed number) turns "7." back into "7", and "7.5" lands as 75.
 */
export function HoursCell(props: {
  value: number;
  onChange: (h: number) => void;
  label: string;
  /** Most hundredths accepted; 2400 (a day) unless the field is a week's total. */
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
