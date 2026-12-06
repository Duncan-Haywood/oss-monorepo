# Worker tests: the 500 ms resend floor, paid once and now pinned (2026-12-05)

Perf track. Bets #1 to #5 that run Better Auth (payapps, jobshop-quote, cmmc, seller-books).

## Reading

`ci_profile.py --runs 600 --top 20` (2026-12-05, 651 jobs): `jobshop-quote CI` 26 job-minutes,
heaviest step `pnpm test:worker` (30 s median). Locally, `vitest run --config
vitest.worker.config.ts --reporter=json` on jobshop-quote: 71 files, 447 tests, 23 s wall, 52 s
summed over workers. The slowest single test outside the per-worker warm-up (the first test of
each worker, ~1.5 s, is schema and module load):

| test | ms |
|---|---:|
| auth-email: resends are rate-limited per user and answer the same for unknown addresses | 2049 |

Timestamps around each request in that test: sign-up 31 ms, each of the four
`/api/auth/send-verification-email` calls 503 to 508 ms.

## Cause

Better Auth 1.7.26 (`dist/api/routes/email-verification.mjs`): a signed-out resend is padded to
`MINIMUM_MS = 500` with `setTimeout`, so "address exists and is unverified" (sends a mail) and
"no such address" (signs a token) answer in the same time. A security property we want, and one
no test asserted: the test checked the body was the same, never the time. The same test, word for
word, is in all four products, so each suite slept 2 s.

## Change

`test/worker/auth-email.test.ts` in payapps, jobshop-quote, cmmc and seller-books:

1. The first resend (known, unverified address) and the unknown-address resend run side by side,
   and **both must take at least 500 ms** (`RESEND_FLOOR_MS`). One 500 ms wait instead of two, and
   the anti-enumeration floor is now pinned: a Better Auth upgrade that drops it fails here.
2. The second and third resends, which only test the per-user throttle (3 per 15 minutes), run
   with `setTimeout` firing at once (`withoutTimerWaits`, a `vi.spyOn` restored in `finally`).
   The tests call `worker.fetch` in the same isolate, so the pad is skipped and nothing else is.
3. Same assertions as before otherwise: 200 for every resend, three mails (sign-up + two resends;
   the third is throttled), no mail to the unknown address.

No product code changed.

## Verification

- That test: 2049 -> 549 ms (jobshop-quote), 546 / 549 / 563 ms in payapps / cmmc / seller-books
  (verbose reporter, one run each; the floor is a fixed sleep, so the before is 2 s in all four).
- Mutation: wrapping the side-by-side pair in `withoutTimerWaits` (a floor of 0) fails with
  `expected 10 to be greater than or equal to 500`. A fourth mail (throttle gone) fails the count.
- Full worker suites with `--sequence.shuffle.files` (the suites run `isolate: false`):
  jobshop-quote 447/447, cmmc 301/301, seller-books 242/242. payapps 797/799: `digest.test.ts`
  and `ga-affidavit.test.ts` fail **on unmodified main too** (same two assertions with this change
  stashed; both read today's date, a Saturday). Not touched here; listed below.
- `tsc --noEmit` and `biome ci` on the four files: clean.

Saved: 1.5 s of test time per suite, 6 s across the four. Wall clock moves less (a suite runs four
workers at once); the lasting part is the pinned floor.

## Not changed (ranked, for the next run)

1. **payapps `digest.test.ts` / `ga-affidavit.test.ts` fail on 2026-12-05** (a Saturday): "lists
   last week's weekdays without a daily report" returns `[]`, and the affidavit text says
   "unpaid for 35…" where the test wants "Send a copy … in 7 days". Date-dependent tests; a
   correctness item for a payapps run, not perf.
2. **Per-worker warm-up, ~1.5 s** for the first test of each Vitest worker in jobshop-quote
   (quickbooks, quickbooks-batch, shop-load all start at 1.4 to 1.8 s, later files at 0.1 to
   0.3 s). Paid once per worker; `--experimental.importDurations.print` would say what is in it.
3. `quickbooks-batch.test.ts` tests take ~300 ms each, flat; probably quote set-up per test.

## Fixed on the way (main was red)

CI on this PR turned up two failures that were red on main for every PR, and both are fixed here:

- **jobshop-site `catalogue-export`**: PRs #21208 and #21234 landed side by side, and neither
  export listed the other page. `pnpm export:catalogue` added the two links.
- **payapps `digest.test.ts` / `ga-affidavit.test.ts`** (item 1 above): the Worker's
  `ctx.now()` is `new Date()`, but the tests' dates were fixed for the week of 2026-11-23. Each
  test now pins `Date` (only `Date`, timers stay real) to 2026-11-23T15:00Z and restores it in
  `afterEach`. Full payapps worker suite, shuffled: 799/799.
