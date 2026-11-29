# Residential takeoff page: click-only modules load on use (2026-11-29)

Bet #6's app (`ventures/residential-takeoff/apps/wall-framing-takeoff`,
served dark at `/residential-takeoff/`) was copied from the free
`wall-framing-takeoff` before that copy's page pass
(`wall-framing-takeoff-page-perf-2026-11-25.md`), so it still loaded the DXF
reader, the schedule solver and sketch-to-plan with the first screen. It had
also gained two more click-only modules since: the lumberyard price-list
reader and the paid material list.

## Reading (before, `9fa45cf66`)

- `node platform/perf/module-exclusive.mjs ventures/residential-takeoff/apps/wall-framing-takeoff/index.html`:
  **120 kB gzip, 22 module files**. `schedule.mjs` 10k, `materiallist.mjs`
  8k, `pricelist.mjs` 6k exclusive; `dxf.mjs` showed 0k because `sketch.mjs`
  imported it too (for `planFromSketch`).
- `node platform/pages/page-bench.mjs --pages=before/index.html,after/index.html --runs=9 --delay=0 --latency=150 --down=1600`
  (`DIST` = a scratch folder holding the old and new copies; CPU 4x, 412x915,
  first visit, interleaved): median DOMContentLoaded **1,910 ms**, 23
  requests, 191 KB.

## Change

Each import was traced to its call sites (`grep -nw` over the inline module):

| module | used in | now |
|---|---|---|
| `dxf.mjs` | plan-file picker (`.dxf`/`.ifc`) and IFC storey change, both `async` | `await lib("./dxf.mjs")` |
| `planFromSketch` (pulled `dxf.mjs` in through `sketch.mjs`) | "Use this sketch" | moved unchanged to `sketchplan.mjs` (same file as the free copy) |
| `schedule.mjs` | "Load example schedule" and "Find the critical path" | `lib()` |
| `pricelist.mjs` | the price-list file picker, already `async` | `lib()` |
| `materiallist.mjs` | the material-list CSV button (a download, not a popup, so an `await` is safe, as the PDF and drawings buttons already do) | `lib()` |

`sketch.mjs` is now byte-identical to the free copy's. The four tests that
called `planFromSketch` import it from `sketchplan.mjs`. A failed fetch says
"Could not load ... try again" in the status line through the existing
`lib()` helper.

## After

- module graph: **80 kB gzip, 18 files** (−40 kB, −33%).
- same bench, same run: median DOMContentLoaded **1,787 ms** (−123 ms, −6%),
  19 requests, **149 KB** (−42 KB). The gain is modest for the same reason as
  the free copy's: `engine.mjs` and `budget.mjs` run on the first screen and
  the HTML itself is ~60 kB gzip.

## Verification

- **Same answers.** A Playwright script served the old and new copies side by
  side and drove: open `fixtures/open-house-plans-2.dxf`, `-1.dxf` and
  `bsi-simple-scene-architecture-ifc2x3.ifc`, downloading the material-list
  CSV after each; load a three-line price-list CSV; load and run the example
  schedule; draw a four-wall sketch, "Use this sketch", and download its
  material list. `#status`, `#errors`, `#priceListOut`, `#schedIn`,
  `#schedOut`, `#skInfo`, every CSV and the body text length were identical;
  no page errors on either. (The IFC fixture has one storey, so the storey
  change handler was not driven; its edit is the same two lines as the free
  copy's, pinned by the test below.)
- **Tests.** `python3 platform/ci/run_venture_tests.py residential-takeoff`:
  1,420 tests, 1,418 pass, 2 skipped (as before), typecheck clean. A new
  `page.test.mjs` test pins that the five modules are not static imports,
  are loaded with `lib()`, export what the page reads, and that `sketch.mjs`
  does not import `dxf.mjs`. The static-import list and two schedule tests
  were updated to the new shape (same wiring checked, not weakened).

## A deploy bug this found

The `pages` CI job failed on the first push: `platform/pages/residential-takeoff-app.mjs`
copies only the modules the page imports, and its `localImports` followed `from`,
`import` and `import()`, not the page's `lib("./x.mjs")` helper. So `materiallist.mjs`
dropped out of the copy. Checking the build on `main` showed the bug was already live:
`pdf.mjs`, `drawings.mjs` and `openingschedule.mjs` (the "Drawings PDF", "Drawings" and
door/window schedule buttons, all `lib()` since the app moved in) were never copied
to `/residential-takeoff/`, so those buttons failed with "Could not load ...". The
live URLs could not be probed from the session (proxy), but the build output was clear.
`localImports` now follows `lib(` too. The test lists all eight on-demand modules, and its
"every module the page imports was copied" loop now covers them.

## Not changed, ranked for the next run

1. `budget.mjs` (14k exclusive) runs in `renderBudget()` on every takeoff, so
   it is first-screen work; deferring it means rendering the budget card
   after the first run, a UI change worth measuring first.
2. The HTML (~249 kB raw, ~60 kB gzip) is now the largest single cost: the
   long explanatory sections could move to the guides the front door already
   links, but that is content work, not a perf change.
3. `bidpackage.mjs`/`bidletter.mjs` stay static: their buttons open a window,
   and an `await` before `window.open` risks the popup blocker.
4. The two copies keep drifting; a sync check for the shared modules would
   have caught this a day earlier.
