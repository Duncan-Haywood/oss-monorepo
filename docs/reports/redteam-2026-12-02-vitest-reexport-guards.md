---
kind: note
date: 2026-12-02
---
# Red team 2026-12-02: campaigns missed suites that reach a file through a re-export

**What happened.** Eight campaigns (64 mutants) on the PayApps bet's shared money and date code:
`sub-certificates.ts`, `estimate.ts`, `job-history.ts`, `property-place.ts`, `late-interest.ts`,
`retainage-release.ts`, `lien-deadline.ts` and `pay-dates.ts` (`legal.ts` had no mutation sites).
Five of the nine escapes were in `pay-dates.ts`, and four of those five were not escapes:
`pay-dates.ts` was split out of `cash-report.ts` on 2026-11-30, and `cash-report.ts` re-exports it
(`export { payDueOn, termsPhrase, ... } from "./pay-dates"`). Its behaviour is tested where it
always was, in `cash-report.test.ts` and in `follow-up-email.test.ts` (which imports
`./cash-report`; it catches `OWNER_PAYMENT_FOLLOW_UP_DAYS` going from 30 to 31).
`redteam.py`'s `vitest_guards` only picked test files that import the target directly, so the
campaign ran `pay-dates.test.ts` alone.

**Fix (the class).** `vitest_guards` now follows re-exports: every source module under the app's
`src/` that does `export * from`, `export * as n from` or `export { ... } from` the target (and
modules re-exporting those, transitively) counts as the target, so tests importing any of them
run. Plain imports are not followed, which would pull in most of the suite. The scan is cached on
file mtimes, so `targets --under ventures/payapps` stays at about 23 s (it was 46 s before the
cache). Test: `prompts/test_redteam.py`, the vitest case, with a two-step re-export chain and a
plain importer that must not count. `pay-dates.ts` now maps to 10 suites, not 1.

**Real test gaps closed** (each test fails with the mutant, passes without):

- `estimate.ts`: a markup-rates object missing a category (saved before the category existed)
  must mark that category up 0%.
- `late-interest.ts`: one day late accrues interest (2,000 cents on $40,000 at 1.5%/month); day
  counts across 2000-02-29 and a century boundary (the year parse is `slice(0, 4)`).
- `retainage-release.ts`: a one-cent dollar release is accepted.
- `pay-dates.ts`: four-digit pay terms such as "0030" are refused.

One equivalent: `estimate.ts`'s purchase-order `taxCents: 0` seed is always overwritten.

**Numbers.** 64 mutants, 54 caught by the suite the tool chose (85.7%); 1 equivalent; after the
new tests and the wider suite, every gap is caught (`redteam.py rerun`). No product defect found:
the date inputs these paths read are already refused unless they are real calendar days in 1900
or later (`isoDate`, red team 2026-11-27 and 2026-11-28).

**For the next run.** Other apps with barrel files (`index.ts` re-exporting a folder) now get their
barrel importers as guards too; if a campaign's suite grows past the 20 s probe because of that,
it is the real guard set, not noise. Worker-pool suites (`*.worker.test.ts`) are still out of
reach, so `src/worker/services/payapps/*.ts` (notices, waivers, estimates) has no campaign target.
