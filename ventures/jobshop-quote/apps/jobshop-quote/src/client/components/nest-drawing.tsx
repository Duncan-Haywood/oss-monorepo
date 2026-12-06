// The nest behind a sheet-metal line's parts-per-sheet count (shared/nest.ts), drawn to scale: the
// stock sheet and every flat-pattern rectangle where the layout puts it, turned parts shaded. Shown
// on the quote line under "Parts per stock piece" when the part has a DXF flat pattern and the
// material row has a sheet size and gap, so the estimator can check the count against the shop's
// own nesting program before the price goes out, and put the count back on the line in one click
// after changing the material there. It reads only; the line keeps whatever count is typed.
import type { FlatBlankMeasures } from "@shared/costing";
import { nestLayoutForPart, nestSummary, type SheetStock } from "@shared/nest";
import { Button } from "./ui";

/** Longest side of the drawing in CSS pixels; the other side follows the sheet's proportions. */
const MAX_PX = 260;

export function NestDrawing({
  flat,
  stock,
  partsPerStock,
  onUse,
}: {
  flat: FlatBlankMeasures | null;
  stock: SheetStock | null;
  /** The count on the line now; the button offers the nest's count when they differ. */
  partsPerStock: number | null;
  onUse?: (partsPerSheet: number) => void;
}) {
  const layout = nestLayoutForPart(flat, stock);
  if (!layout || !stock) return null;
  // Drawn with the sheet's length running left to right, so a 48 × 96 sheet lies flat on the page.
  const scale = MAX_PX / Math.max(stock.widthIn, stock.lengthIn);
  const w = stock.lengthIn * scale;
  const h = stock.widthIn * scale;
  const n = layout.partsPerSheet;
  return (
    <div className="mt-2 text-xs text-stone-600" data-testid="nest-drawing">
      <svg
        role="img"
        aria-label={`Nest: ${n} parts on the sheet`}
        width={w}
        height={h}
        viewBox={`0 0 ${stock.lengthIn} ${stock.widthIn}`}
        className="max-w-full"
      >
        <rect
          x={0}
          y={0}
          width={stock.lengthIn}
          height={stock.widthIn}
          fill="#f5f5f4"
          stroke="#78716c"
          strokeWidth={1 / scale}
        />
        {layout.parts.map((p) => (
          <rect
            key={`${p.xIn},${p.yIn}`}
            x={p.yIn}
            y={p.xIn}
            width={p.alongIn}
            height={p.acrossIn}
            fill={p.turned ? "#bae6fd" : "#e0f2fe"}
            stroke="#075985"
            strokeWidth={1 / scale}
          />
        ))}
      </svg>
      <p className="mt-1">
        {nestSummary(layout, stock)} Each part is drawn as its flat pattern's bounding rectangle
        {layout.parts.some((p) => p.turned) ? "; darker parts are turned 90°" : ""}.
      </p>
      {onUse && partsPerStock !== n && (
        <Button variant="secondary" className="mt-1" onClick={() => onUse(n)}>
          Use {n} per sheet
        </Button>
      )}
    </div>
  );
}
