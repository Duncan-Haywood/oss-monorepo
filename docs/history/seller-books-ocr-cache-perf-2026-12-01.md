# Seller Books: the receipt reader's engine stays in the browser cache (perf, 2026-12-01)

Perf track, version 0, item 4 ("what visitors wait on"). Bet #5 (`portfolio/monetization/bets.md`),
`ventures/seller-books/apps/seller-books`. No agent-workable `perf:` backlog item; the security queue had
nothing to claim. Item 1 of `seller-books-receipt-ocr-warm-perf-2026-12-01.md`'s "not changed" list.

The "Fill from a receipt photo" button reads a receipt in the browser with tesseract.js, served by the app
under `/ocr/` (worker, three WebAssembly core builds, the English model). The model is kept in IndexedDB
after the first read; the worker and core (about 1.5 MB gzipped) were only in the HTTP cache, served with
Workers static assets' default `Cache-Control: public, max-age=0, must-revalidate`. So every returning
visit asked the server again for each file before the reader could start.

First, `route-closure.mjs` on the lazy routes (the check that found zod in Job Shop Quote's customer page
the same day): nothing to take. Every route is 6 to 24 kB gzipped above a 114.5 kB entry, with no shared
schema chunk.

## Change

- `vite.config.ts`: the OCR files move to `ocr/tesseract-<tesseract.js version>-eng-<model package
  version>/` (`OCR_DIR`, today `ocr/tesseract-7.0.0-eng-1.0.0`). tesseract.js chooses the core and model
  by file name, so the version goes in the directory. The plugin passes the directory to the client
  through `define` (`import.meta.env.OCR_DIR`), so `vite.config.ts` and the e2e config agree with
  `src/client/lib/ocr.ts`. Unit tests, which run without the plugin, keep the plain `ocr` path.
- `public/_headers`: `/ocr/*` gets `Cache-Control: public, max-age=31536000, immutable`. That is safe
  because a dependency bump changes the directory name.
- Under `BASE_PATH` (not deployed yet, `docs/DEPLOY.md`, "Path prefix"), the plugin rewrites the rule to
  `<BASE_PATH>/ocr/*` in the built `_headers`. Cloudflare's asset worker matches header rules against
  the full request path, not the `base_path`-stripped one (`attachCustomHeaders` in miniflare's
  `assets.worker.js`). Checked: `BASE_PATH=/seller-books/app vite build` writes
  `/seller-books/app/ocr/*`.

## Reading

Both builds served by `vite preview`, which runs the real asset worker and `_headers` in miniflare. Before is
`origin/main` at `ed667881e`, after is this branch. Chromium, one fresh context per run: the first visit
fetches the worker, the SIMD core and the model. Then the page reloads under CDP throttling (150 ms
latency, 20 Mbit/s), and the clock times fetching the same three files again. 7 runs each.

| | before | after |
|---|---:|---:|
| `Cache-Control` on `/ocr/...` | `public, max-age=0, must-revalidate` | `public, max-age=31536000, immutable` |
| requests on the revisit | 3 conditional (revalidated) | 0 (all three from disk cache) |
| median time to have the files | **201 ms** (192 to 228) | **47 ms** (45 to 57) |

About one round trip saved on every receipt read after the first. On a phone link with 300 ms or more of
latency, the saving grows with the round trip. The script is `revisit.mjs` (Playwright, CDP
`Network.emulateNetworkConditions`). It is not committed: the numbers above and this description are
enough to repeat it.

## Verification

- Same answers: the five OCR files in the after build are byte-identical (`cmp`) to the before build's,
  only moved. The Worker bundle (`dist/seller_books/index.js`) is byte-identical.
- `test/unit/ocr-cache.test.ts` (new): `OCR_DIR` names the installed tesseract.js and model versions, and
  `_headers` caches `/ocr/*` and nothing else.
- `test/e2e/21-receipt-photo.spec.ts` now matches the versioned paths. Both specs pass: a receipt read end
  to end, and the engine warming when the picker opens, with one worker load.
- `pnpm typecheck` is clean and `biome ci` is clean on the four files. `pnpm test`: unit 60 files and 585
  tests, worker 48 files and 221 tests, all pass.

## Not changed (ranked, for the next run)

1. **The prefix build overwrites `.wrangler/deploy/config.json`.** `vite build --outDir <elsewhere>` points
   it at that other directory, and a later `vite preview` then serves the wrong build. That cost this run
   a confused 404. Build into `dist/` and copy aside, as `worker-startup.mjs`'s note says.
2. Item 1 of `seller-books-app-first-load-perf-2026-11-27.md` (prefetch the P&L after sign-in) still
   stands.
3. The same long-cache pattern fits the other bets that serve tesseract.js from `/ocr/`: PayApps' scanned
   schedule-of-values import and Job Shop Quote's drawing OCR. Check each one's `vite.config.ts` and
   `_headers` first.
4. Three core builds still ship and a browser loads one. That costs deploy size, not visitor time.
