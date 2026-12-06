// What an empty P&L, Schedule C worksheet, Sales or Estimated tax page says instead of rows of $0.00
// (src/shared/books-span.ts): no books yet (point at the first import), or books in another year (a
// button to show that year).
import { type BooksSpan, emptyHint } from "@shared/books-span";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { api, orgPath } from "../lib/api";

export function useBooksSpan(orgId: string) {
  return useQuery({
    queryKey: ["books-span", orgId],
    queryFn: () => api<BooksSpan>(orgPath(orgId, "/getting-started/years")),
    staleTime: 60_000,
  });
}

/**
 * A shop with nothing imported: point an editor at the first import, tell a viewer who can. `title` lets
 * a page name what it lacks ("No sales yet" on Sales); the default is the whole-books wording.
 */
export function NoBooksCard({
  orgId,
  canEdit,
  title = "Nothing imported yet",
}: {
  orgId: string;
  canEdit: boolean;
  title?: string;
}) {
  return (
    <section className="card" data-testid="empty-range" data-kind="no-books">
      <h2 className="font-medium">{title}</h2>
      <p className="mt-1 text-sm text-stone-600">
        {canEdit ? (
          <>
            The figures fill in from your marketplace reports.{" "}
            <Link to="/o/$orgId/imports" params={{ orgId }} className="text-brand-700 underline">
              Import your first report
            </Link>{" "}
            (eBay, Etsy, Poshmark, Mercari, Depop, Whatnot and more), uploaded as you downloaded it.
          </>
        ) : (
          "The figures fill in once an owner, admin or editor of this shop imports a marketplace report."
        )}
      </p>
    </section>
  );
}

export function EmptyRangeHint({
  orgId,
  from,
  to,
  rangeHasRows,
  canEdit,
  what,
  onShowYear,
}: {
  orgId: string;
  from: string;
  to: string;
  /** The page's own answer; undefined while it loads (no hint then). */
  rangeHasRows: boolean | undefined;
  canEdit: boolean;
  /** "sales" / "figures": what the page found none of. */
  what: string;
  onShowYear: (year: number) => void;
}) {
  const span = useBooksSpan(orgId);
  const hint = rangeHasRows === undefined ? null : emptyHint(span.data, from, to, rangeHasRows);
  if (!hint) return null;
  if (hint.kind === "no-books") return <NoBooksCard orgId={orgId} canEdit={canEdit} />;
  const single = from.slice(0, 4) === to.slice(0, 4) ? from.slice(0, 4) : null;
  return (
    <section className="card" data-testid="empty-range" data-kind="elsewhere">
      <p className="text-sm">
        No {what}{" "}
        {single && from.endsWith("-01-01") && to.endsWith("-12-31")
          ? `in ${single}`
          : `from ${from} to ${to}`}
        . Your books run from {hint.first} to {hint.last}.
      </p>
      <button
        type="button"
        className="btn-secondary mt-2"
        onClick={() => onShowYear(hint.suggestYear)}
      >
        Show {hint.suggestYear}
      </button>
    </section>
  );
}
