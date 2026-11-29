---
kind: note
subjects: [payapps]
---
# useMutation reads a stale closure right after a programmatic fill (payapps, 2026-11-29)

**What broke.** `priv-payapps-deploy.yml` went red on main (run 46282437650,
commit f41c7042d) on `test/unit/opening-balance.test.tsx`, which PR #20406 had
already treated as a slow test by raising its limit to 15 s. The failure dump
showed the form filled from the continuation sheet (application no. `4`) and,
under it, the save error "Enter the number of the last application made
elsewhere". So the save ran, but it checked an empty form.

**Why.** TanStack Query v5's `useMutation` hands the new options (and so the new
`mutationFn` closure) to its observer in an effect after the render. The sheet
fill sets state from an async callback; if the Save click lands after that
render commits but before its passive effect runs (likely on a loaded CI
runner), `mutate()` calls the previous render's `mutationFn`, which closes over
the form as it was before the fill.

**Fix.** `OpeningBalance` now passes the form as the mutation's variables
(`save.mutate({ form, showReleased, lines })`), so `mutationFn` reads only what
it is handed. PR #20437 landed it; PR #20438 reached the same fix in parallel
and kept only this note.

**For the next run.** The same "mutationFn reads component state" pattern is in
most of payapps' 63 components that call `useMutation`. It is harmless when a
person types and then clicks, because the effect has long since run. It matters
where state is set programmatically (a file read, an import, an OCR result) and
the save can follow straight away. When a test of such a form flakes with a
validation error the DOM contradicts, look here before raising a timeout.
