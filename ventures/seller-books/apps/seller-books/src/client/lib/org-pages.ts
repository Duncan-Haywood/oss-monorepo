// The signed-in shop pages (routes/org.tsx: the shop's navigation and the P&L) load on demand
// (router.tsx). The router and the shop list share this one loader, so the list can start the
// download as soon as it knows the visitor is signed in, and the click that opens a shop finds
// the chunk already there instead of waiting a round trip for it
// (docs/history/seller-books-signed-in-prefetch-perf-2026-12-04.md).
export const loadOrgPages = () => import("../routes/org");

/** Start loading the shop pages without waiting; a failed fetch is left for the click to retry. */
export function warmOrgPages(): void {
  loadOrgPages().catch(() => {});
}
