// The tightest tolerance read from a part's tolerance text and what to check before pricing it
// (shared/tolerance.ts). Shown on the RFQ review under the Tolerances field and on the quote line
// beside the operations, where the cycle times are set. A general class with no size written
// (ISO 2768-m) is read at the untoleranced dimensions in the part's drawing text when it has them
// (shared/drawing-sizes.ts), else at the part's own sizes from its measured CAD file. It reads only.
import type { GeometryFeatures } from "@shared/geometry";
import { type PartSize, partSizesFromGeometry, toleranceNote } from "@shared/tolerance";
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
  drawingSizes,
}: {
  text: string;
  prefix?: string;
  geometry?: GeometryFeatures | null;
  drawingSizes?: PartSize[];
}) {
  const partSizes = drawingSizes?.length ? drawingSizes : partSizesFromGeometry(geometry);
  const note = toleranceNote(text, { partSizes });
  if (!note || note.band === "standard") return null;
  return (
    <p className="text-xs text-stone-600" data-testid="tolerance-check">
      <Badge tone={TOLERANCE_TONE[note.band]}>{note.label}</Badge> {prefix}
      {note.detail} {note.advice}
    </p>
  );
}
