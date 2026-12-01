// The tightest tolerance read from a part's tolerance text and what to check before pricing it
// (shared/tolerance.ts). Shown on the RFQ review under the Tolerances field and on the quote line
// beside the operations, where the cycle times are set. With the part's measured CAD file, a general
// class with no size written (ISO 2768-m) is read at the part's own sizes. It reads only.
import type { GeometryFeatures } from "@shared/geometry";
import { partSizesFromGeometry, toleranceNote } from "@shared/tolerance";
import { Badge } from "./ui";

const TOLERANCE_TONE = {
  standard: "stone",
  close: "sky",
  tight: "amber",
  precision: "red",
} as const;

export function ToleranceCheck({
  text,
  prefix,
  geometry,
}: {
  text: string;
  prefix?: string;
  geometry?: GeometryFeatures | null;
}) {
  const note = toleranceNote(text, { partSizes: partSizesFromGeometry(geometry) });
  if (!note || note.band === "standard") return null;
  return (
    <p className="text-xs text-stone-600" data-testid="tolerance-check">
      <Badge tone={TOLERANCE_TONE[note.band]}>{note.label}</Badge> {prefix}
      {note.detail} {note.advice}
    </p>
  );
}
