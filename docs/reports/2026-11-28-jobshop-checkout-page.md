---
kind: milestone
date: 2026-11-28
subjects: [jobshop-quote, billing]
---
# Job Shop Quote can take a Paddle payment once the owner flips one variable (2026-11-28)

**What was missing.** Job Shop Quote (paid bet #2) is live on the free plan at
`jobshop-quote.marisstella.app`. Three gaps stood between it and a working checkout, none of them
visible from the app:

1. Its deploy read only `JOBSHOP_BILLING_API_KEY`, which is unset. The owner's one Paddle key is saved
   as `PADDLE_API_KEY` (key check run 46006688313), so the catalog sync never ran: no products, no
   price ids.
2. It had no notification destination. Without a webhook secret a paid subscription would never have
   reached the shop's plan.
3. It had no checkout page. A Paddle Billing checkout is a payment link, `<page>?_ptxn=<txn>`, on an
   approved domain whose page loads Paddle.js with a client-side token
   (docs/reports/2026-11-27-paddle-checkout-page.md). With `JOBSHOP_BILLING_PROVIDER=paddle` set, the
   first buyer would have landed on the SPA, which can't show a checkout.

**What landed (slug `jobshop-checkout-page`; PR 1/2 #20230 added the gate allowlist entries).**

- `priv-jobshop-quote-deploy.yml`: the key falls back to `BILLING_API_KEY` and then `PADDLE_API_KEY`,
  as PayApps and Seller Books do, in the catalog sync and the Worker secret push. Two new steps,
  "Paddle notification destination" and "Paddle checkout page", match PayApps' steps. Their secrets
  reach the Worker through 0600 files, and the run summary prints both states.
- `packages/billing`: `paddle-webhook.ts`, its test and its CLI, byte-identical to PayApps' copy
  (`check_billing_copies.py` holds shared files equal). Seller Books, CMMC and E-invoice still lack
  them.
- Worker: `GET /pay` and `/pay/:orgId` (`src/worker/routes/pay.ts`) return to `/app/<org>/billing`.
  Checkout passes `checkoutPageUrl`. `ports/billing.ts` keeps Paddle off without a valid client
  token. `wrangler.jsonc` runs the Worker first on `/pay`.

**Verified.** Worker suite: 56 files, 334 tests (including the new `pay-page.test.ts`). Unit suite:
75 files. Billing package: 35 tests for webhook and checkout page. `tsc` and biome are clean.
`secrets_inventory.py` and `check_billing_copies.py` are clean. **Not verified:** the first deploy's
calls to Paddle with the live key. Read its summary.

## For the next run

1. Read the next `jobshop-quote-deploy` summary. "token set" plus a destination state means the key
   has the permissions. "failed" means the log names the permission missing from `PADDLE_API_KEY`.
2. Owner, in the Paddle dashboard: approve `jobshop-quote.marisstella.app` under Website approval,
   then set `JOBSHOP_BILLING_PROVIDER=paddle`. One real Shop-plan purchase and refund comes before
   the marketing site says paid plans are on sale.
3. Seller Books (bet #5) needs the same port: the `/pay` page and both deploy steps.
