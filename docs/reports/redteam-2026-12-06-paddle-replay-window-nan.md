---
kind: note
date: 2026-12-06
---
# Red team 2026-12-06: the shared billing package (payapps and four siblings)

**Target:** `ventures/payapps/packages/billing/src/` (bet #1's checkout and
entitlement code; the same package is copied into cmmc, einvoice-pro,
jobshop-quote and seller-books and held byte-identical by
`platform/ci/check_billing_copies.py`).

## Campaigns

| File | Seeded | Caught | Escaped |
| --- | --- | --- | --- |
| entitlement.ts | 8 | 8 | 0 |
| paddle-webhook.ts | 8 | 8 | 0 |
| subscription-events.ts | 8 | 6 | 2 (1 equivalent, 1 gap) |
| checkout-token.ts | 8 | 8 | 0 |

Catch rate 96.8% before the fix (30/31 non-equivalent), 100% after.

- **Gap:** `nextLifecycleStamps` could clear `canceledAt` on a `past_due` or
  `paused` event and no test noticed. New test in
  `subscription-events.test.ts`.
- **Equivalent:** `apply: false` changed to `apply: true` in a type annotation,
  which is stripped before the code runs.

## Real defect (patched)

`verifyPaddleSignature` rejected stale events with
`Math.abs(now - ts) > tolerance`. A comparison with NaN is always false, so a
`toleranceSeconds` of NaN (for example `Number()` of an env var that isn't set),
an infinite one, or a NaN `nowMs` turned the 5-minute replay window off. In that
state a captured, correctly signed event from a year earlier verified. No app
passes `toleranceSeconds` today, so this was latent. The check is now written as
"not within a finite tolerance", so all three inputs fail closed. The failing
test was written first, in `paddle.test.ts`.

## For the next run

- The billing package is well guarded: three of four campaigns caught
  everything. The apps' own billing services (`apps/*/src/services/billing.ts`)
  only join `redteam.py targets` after `pnpm install --frozen-lockfile` in the
  venture. They are the next layer to attack (the webhook route, how the
  checkout row gets consumed).
- Pattern worth a wider sweep: guards written as `if (x > limit) reject` where
  `limit` or `x` can be NaN. Write them as `if (!(x <= limit)) reject`.
