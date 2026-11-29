---
kind: milestone
date: 2026-11-29
subjects: [grants, billing]
---
# Grant Autopilot has its own Paddle checkout page (2026-11-29)

**What was missing.** Grant Autopilot (paid bet #7, live at https://marisstella.app/grants/) had
its paid path built against a fake provider. Its GO-LIVE.md asked the owner to make a Paddle *hosted
checkout* and paste its launch URL as the account's default payment link, and said that if Paddle
refused that URL, "the fallback is a small page on our domain that loads Paddle.js, which isn't
built". PayApps (PR #19818) and Job Shop Quote (PR #20232) already have that page and the deploy
steps that wire it up. Grants did not.

**What landed** (private-monorepo PR 491, slug `grants-checkout-page`), ported from PayApps:

- `packages/billing/src/paddle-checkout-page.ts` with its test and CLI. Unlike PayApps' copy, the app
  URL may carry a base path and the page path is a parameter (`--pay-path /api/billing/pay`).
- `apps/grants/src/worker/routes/billing-pay.ts`: `GET /api/billing/pay[/:orgId]`. It sits under
  `/api` because a prefixed build runs the Worker only for `<base>/api/*`; everything else is the
  SPA. It has a Paddle-only CSP and COOP `same-origin-allow-popups`, and `middleware/security.ts`
  now keeps that one COOP value instead of overwriting it. The checkout route passes the page as
  the transaction's `checkout.url` once `BILLING_CLIENT_TOKEN` is set.
- `grants-deploy.yml`: a "Paddle checkout page" step (production, continue-on-error) passes the
  token to the Worker through a 0600 file and adds a summary line.

**Verified locally.** Private CI has been red on every run since 2026-11-27. Locally: worker 631/631,
billing package 103/103 and unit 1,660 pass; typecheck and biome are clean. One unit test,
`pages.smoke.test.tsx` › dashboard, fails the same way on private `main`. It is not related and is
still open.

**Still the owner's** (GO-LIVE.md): a Paddle key with client-token and checkout-settings
permissions as the private repo's `BILLING_API_KEY`, `marisstella.app` approved in Paddle, and
`BILLING_PROVIDER=paddle`.

**Next for a run on grants:**
- Grants' deploy still reads only `secrets.BILLING_API_KEY`. The owner's key is saved as
  `PADDLE_API_KEY` in oss-monorepo (docs/reports/2026-11-28-jobshop-checkout-page.md); check what
  the private repo has.
- Grants still asks the owner to create the notification destination by hand. PayApps'
  `paddle-webhook.ts` step does it as code and is the next port.
- Fix the dashboard smoke test.
