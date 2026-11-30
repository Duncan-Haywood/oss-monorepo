// Phone layout for report tables (below `sm`): each table row becomes a wrapped block, the pattern the
// job page's change orders and RFIs use, so a row's money reads without scrolling sideways. The header
// row is hidden there, so a cell carries its column name as a small label above the value.

export function PhoneLabel({ children }: { children: string }) {
  return <span className="block text-xs font-normal text-slate-500 sm:hidden">{children}</span>;
}

/** A table row that wraps as a block on a phone. */
export const PHONE_ROW =
  "max-sm:flex max-sm:flex-wrap max-sm:items-baseline max-sm:gap-x-3 max-sm:gap-y-1 max-sm:border-b max-sm:border-slate-100 max-sm:py-2";
/** A cell that drops its table border and padding on a phone. */
export const PHONE_CELL = "max-sm:border-0 max-sm:p-0";
/** A money cell that shares its line with two or three others on a phone, label above. */
export const PHONE_MONEY = `${PHONE_CELL} max-sm:min-w-0 max-sm:flex-1 max-sm:basis-1/4 max-sm:text-left`;
