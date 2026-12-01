# Residential takeoff page: off-screen cards skip layout (2026-12-01)

Perf track. Bet #6's app (`ventures/residential-takeoff/apps/wall-framing-takeoff`,
served dark at `/residential-takeoff/`) and its free front door
(`ventures/wall-framing-takeoff`) are one long page: 31 `.card` sections, about
4,300 elements once the example house's takeoff has rendered its order, cut list,
board-by-board list, budget and drawings. Every load runs that takeoff, and every
"Run the takeoff" click re-renders it, so the browser laid out and painted the whole
page each time, most of it far below the screen.

## Reading (before, `edace3254`)

A Chromium trace of a first load (Playwright + CDP, CPU 4x, 412x915, served from a
local folder, summing complete events on the renderer main thread; script in the
run record's notes), six runs: main-thread `RunTask` median **~1,000 ms**, of which
`Layout` 140 to 350 ms (five layouts; the last one, after the module, covers 3,993
layout objects in 145 ms), `UpdateLayoutTree` 60 to 110 ms and `Paint` + `PrePaint`
40 to 100 ms. A CPU profile of the same load put the rest in the takeoff itself
(`takeoff` 295 ms inclusive, the stock solver about half of it) and in `(program)`.

The "Run the takeoff" click, timed from `click()` to the next frame
(`requestAnimationFrame` then `setTimeout 0`), 11 fresh loads each: median **118 to 136 ms**.

## Change

One CSS rule in both copies:

```css
.card { content-visibility: auto; contain-intrinsic-size: auto 600px; }
```

A card more than about a screen away from the viewport keeps its box (600 px until it
has rendered once, then its real height, the `auto` keyword) but skips style, layout
and paint until it is scrolled near. The cards already clip their overflow
(`overflow-x: auto`), so the paint containment this implies clips nothing new. The
`More free building calculators` nav was left out for that reason: it does not clip
today, and containment could cut a link's focus ring at its edge.

## After

| bet #6 app, CPU 4x | before | after |
|---|---:|---:|
| main-thread work on load (trace `RunTask`, median of 5 to 6) | ~1,000 ms | ~765 ms |
| `Layout` on load | 140 to 350 ms | 68 to 84 ms |
| "Run the takeoff" to next frame (median of 11) | 118 ms | 67 ms |
| `page-bench.mjs` (7 runs, 150 ms, 1.6 Mbit/s): LCP / load / blocking | 348 / 1,859 / 487 ms | 280 / 1,759 / 415 ms |
| `page-bench.mjs` DOMContentLoaded | 1,759 ms | 1,745 ms (no change: the big layout lands after it) |

The free copy, same method: `RunTask` 946 to 1,053 ms → 578 to 829 ms, `Layout`
190 to 255 ms → 59 to 96 ms, click to next frame 102 → 78 ms.

## Verification

- **Same page.** For both copies at 412 and 1280 px wide, every element's
  `getBoundingClientRect` (4,335 and 4,210 elements) after scrolling the whole page
  once was identical to the old page's, to the hundredth of a pixel. The output HTML
  of `#summary`, `#order`, `#budget`, `#cuts`, `#boards`, `#status`, `#errors` and
  `main` after the load and one "Run the takeoff" click was identical too.
  Section screenshots differed by a pixel row in places; the geometry check shows
  that was where the scroll landed, not the layout.
- **What differs before a visitor scrolls:** an unvisited card counts as 600 px, so
  the scrollbar's length is an estimate until the page has been scrolled
  (phone: 22,949 px estimated vs 27,754 px real). Chrome's scroll anchoring keeps
  the content still while cards below grow; find-in-page, anchors and screen readers
  still reach skipped content.
- **Tests:** `python3 platform/ci/run_venture_tests.py residential-takeoff wall-framing-takeoff`:
  residential-takeoff 1,716 tests (2 skipped, as before), wall-framing-takeoff 1,501 tests
  (1 skipped, as before), 0 failed; the site page checks (css-lint and six more) and the
  `@ts-check` typecheck passed.

## Dead end on the way

`money()` showed 75 ms self time (4x) in the load profile, from
`toLocaleString('en-US', {...})` building an ICU formatter per call. A reused
`Intl.NumberFormat` gives identical strings (20,000 random values plus edge cases)
but measured in Chrome the per-call cost is 13 µs (0.13 ms at 4x), 47 calls a run:
the 75 ms is the one-off ICU set-up of the first call, which a shared formatter only
moves. Not changed. Counting calls before trusting a throttled profile's self time
(the perf prompt's advice) caught it.

## Not changed, ranked for the next run

1. The takeoff on load (`takeoff` ~295 ms at 4x on the example house, half of it
   `solveStock`) is the product's answer; showing it is the point of the example.
   Yielding before it would move DOMContentLoaded, not the work.
2. The 163 kB inline module: compile is ~21 ms at 4x; moving it to a file would let
   repeat visits use V8's code cache and HTTP 304s, a small gain for daily users.
3. The other `toLocaleString` callers (`schedule.mjs`, `insulation.mjs`) run a few
   times per click; nothing to take.
4. Other long tool pages with many result cards may gain the same way; measure
   `Layout` in a trace first (a short page gains nothing).
