# einvoice-pro workspace: revisits revalidate, the module chain is one round trip shorter (2026-11-29)

Perf track, bet #3 (e-invoice fix-and-explain). The accountant workspace at
`/app` (`ventures/einvoice-pro/apps/einvoice-preflight/pro/web/`) is the page a
paying customer opens every working day, so a revisit is the load that counts.

## Reading

- `run_venture_tests.py --times 15` put `einvoice-pro` at 43.7 s with no perf
  pass on record, but `suite_file_times.py einvoice-pro` showed a flat suite:
  295 files, 51.5 s summed, slowest file 1.4 s, ~0.17 s a file (Node start-up).
  No lever there; not changed.
- The four workspace files (`/app`, `app.js` 124 kB / 36.6 kB gz,
  `workspace-lib.mjs` 18 kB / 6.5 kB gz, `app.css` 6 kB) were served
  `cache-control: no-cache` **with no ETag** (`pro/server.mjs`). `no-cache`
  makes the browser revalidate, and with nothing to revalidate against it
  downloads every byte again on every visit.
- `workspace-lib.mjs` is imported by `app.js`, so the browser found it only
  after `app.js` arrived: three round trips (page, `app.js`, its import).

## Change

- `pro/server.mjs`: each workspace file gets a weak ETag (sha-256 of the
  bytes, computed once with the file cache) and an `If-None-Match` match
  (weak comparison, lists and `*`, RFC 9110 13.1.2) answers 304 with no body
  and the same headers. Weak because Cloudflare weakens a strong ETag when it
  compresses. Same path for the Node host and the Worker (the fetch adapter
  passes the header through and drops a 304's body).
- `pro/web/index.html`: `<link rel="modulepreload" href="/app/workspace-lib.mjs">`,
  so both modules load in parallel. CSP is unchanged (`script-src 'self'`).
- Tests: `pro/signup.test.mjs` pins ETag shape, 304 with no body for the four
  files and four `If-None-Match` forms, 200 with the same bytes on a stale
  tag, and that every module `app.js` imports is preloaded (a new import
  without a preload fails it). `pro/worker.test.mjs` checks the 304 through
  the Worker adapter.

## Measurement

`node eval/app-load-bench.mjs` (in the app folder): Playwright against the real
pro handler, gzip as Cloudflare serves it, CDP throttling of 150 ms latency
and 1.6 Mbps down, time from navigation to the rendered `#app`, median of 7
fresh contexts; "revisit" is the second load in the same context.

| | first visit | revisit | revisit requests |
|---|---:|---:|---|
| before | 741 ms | 738 ms | 4 × 200 (≈45 kB gz again) |
| after | 590 ms (596 on a rerun) | 362 ms (363) | `/app` 200 (0.4 kB), 3 × 304 |

First visit −20% (one round trip fewer), revisit −51%.

## Not changed (ranked, for the next run)

1. `app.js` at 36.6 kB gz is one file: splitting the convert screen
   (`convertView`) out behind a dynamic import would trim the first visit,
   but first visits are rare for a logged-in tool; measure the parse cost on a
   throttled CPU first.
2. Long-lived caching with hashed file names would remove even the 304
   round trips, but needs a build step the app does not have; the 304s cost
   one parallel round trip.
3. The legal pages (`/app/terms` ...) are also `no-cache` without an ETag;
   they are small and rarely revisited.
4. The test suite (above): flat, Node start-up bound.
