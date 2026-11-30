# Tool pages: the shared chrome script loads deferred (2026-11-30)

Perf track. Every tool page on marisstella.app (the free tools, including
bet #1's front door `/pay-app-guides/`) ended its body with a
parser-blocking `<script src="../pf-site.js" data-pf-slug="...">`, injected
by `injectChrome` in `platform/pages/build.mjs`. Every hub, category,
compare, guide and industry page already loaded the same file with `defer`.
The file's own comment says neither half needs to run before the venture's
module, and both halves wait for `DOMContentLoaded` or run at once when the
document is no longer `loading`. So tool pages now defer it too.

## How it was found

Bets first. Pool reading (`ci_profile.py --runs 600 --top 25`, 03:16 to
04:05Z): 894.9 job-minutes; the top consumers are CodeQL, the `priv-*`
Security gate, Portfolio Pages and ventures tests. The perf backlog's two
items (P063, P064) are owner rows. Checked and left alone (dead ends, for
the next run):

- **payapps-site home** (`/payapps/`): the hero screenshot is
  `loading="lazy"`. A/B with it eager and `fetchpriority="high"` (1280x800,
  150 ms, 1.6 Mbit/s, 7 runs): LCP 432 vs 440 ms, the LCP is the headline
  text, and the image sits below the fold. Lazy is right.
- **Pages suite** (`node --test` in `platform/pages`): 296 s wall, 2,243
  tests; the first test to await the shared build reads 246 s. That is the
  full build, worked over by some 25 earlier passes
  (`pages-test-perf-*.md`); nothing new to take.
- **einvoice-pro suite** (`suite_file_times.py einvoice-pro --jobs 4`): 305
  files, 15.0 s wall, none over 1.3 s. Node start-up, nothing to take.
- **Live front doors** (`page-bench.mjs`, `BASE_URL=https://marisstella.app`,
  3 runs, 150 ms, 1.6 Mbit/s): `/payapps/`, `/cmmc/`, `/seller-books/` all
  DCL about 530 ms; `/residential-takeoff/` 1,669 ms with 278 ms blocking
  (already has modulepreload links; a CPU profile puts 186 ms of 4x time in
  `engine.mjs`, the stock solver on the example plan, and ~630 ms in
  `(program)` for the 260 kB page, 152 kB of it the inline module);
  `/pay-app-guides/` DCL 1,059 ms, LCP 736 ms. The request timeline of the
  last showed the parser waiting at `pf-site.js`.

## Change

One attribute: `injectChrome`'s footer tag gains `defer`, matching the other
page builders. The comment on `CHROME_MODULE_FILE` records why. A new
`build.test.mjs` test pins the deferred tag.

## Verification

- **Same output otherwise.** `node platform/pages/build.mjs --only=pay-app-guides,ebay-fee-calculator`
  before (stashed) and after: 158 files differ; 156 differ only in that
  tag, the other two are `sw.js` (its cache name hashes the output) and
  `version.json` (build time).
- **Same page.** Both builds served side by side and loaded in Chromium
  (412x915) for `/pay-app-guides/`, `/ebay-fee-calculator/` and one of its
  guides: the post-load `document.documentElement.outerHTML` (tag
  normalised) is identical, the `portfolio-hub-usage` counter in
  `localStorage` records the same view, no page errors either way.
- **Timing.** `page-bench.mjs` on the built site, the after page copied next
  to the before as `index-b.html`, 9 interleaved runs, 4x CPU, 412x915,
  CDP network 150 ms and 1,600 kbit/s, first visit, medians:

  | page | FCP ms | LCP ms | DCL ms | blocking ms |
  |---|---:|---:|---:|---:|
  | /pay-app-guides/ before | 580 | 672 | 964 | 40 |
  | /pay-app-guides/ after | 528 | 620 | 914 | 0 |
  | /ebay-fee-calculator/ before | 572 | 720 | 1,015 | 128 |
  | /ebay-fee-calculator/ after | 576 | 704 | 1,038 | 118 |

  A first A/B on a mirror of the live `/pay-app-guides/` gave the same
  shape (FCP 568 -> 516, LCP 684 -> 616, DCL 968 -> 922, blocking 50 -> 2).
  So: about 50 ms off first paint and LCP on a short page, where the parser
  reaches the tag before the script arrives; within noise on a 200 kB page,
  where the script is long downloaded by the time the parser gets there.
  Requests and bytes are unchanged.
- **Tests.** Full `platform/pages` suite, see the run record's notes.

## Not changed, ranked for the next run

1. `/residential-takeoff/` (bet #6): the example takeoff runs the stock
   solver before DOMContentLoaded (186 ms at 4x), and the 152 kB inline
   module cannot be cached between visits. Moving it to a file would let a
   returning visitor skip it, but `residential-takeoff-app.mjs` and
   `page.test.mjs` read the inline module, so measure a repeat visit first.
2. `platform/daily/render.mjs` still loads `pf-site.js` parser-blocking on
   the internal daily brief; not a visitor page.
3. The Cloudflare beacon (10 kB) competes with the page's own requests on a
   slow link; it is the analytics provider's script and stays.
