# Deploying Job Shop Quote

One Cloudflare Worker (`jobshop-quote`) serves the SPA and the API, with a D1 database
(`jobshop-quote`), an R2 bucket for drawings, CAD files and sent quote PDFs (`jobshop-quote-files`),
Workers AI for drawing text, two Workers Rate Limiting namespaces (1201-1202), a daily cron for
quote expiry and Cloudflare Email Service for account and quote mail. The workflow
[`priv-jobshop-quote-deploy.yml`](../../../../../.github/workflows/priv-jobshop-quote-deploy.yml) (ported from `private-monorepo` on 2026-11-27, see [the workspace's DEPLOY.md](../../../DEPLOY.md))
does the whole deploy; there are no dashboard steps beyond the settings below. It is a port of
payapps' deploy (`apps/payapps/docs/DEPLOY.md`), with the differences listed at the end.

**It runs on every merge to `main` that touches `ventures/jobshop-quote/`** (Markdown-only changes
excepted) and by hand (Actions -> jobshop-quote-deploy -> Run workflow, from `main`). The push trigger
was added on 2026-11-27, after two good manual runs (46013246899, then 46018975911 on
`jobshop-quote.marisstella.app` with `email: true`), once the launch items in "Before strangers sign
up" that sign-up needs were done. A push run always runs the full checks; `skip_checks` is a dispatch
input only. To gate each run, add required reviewers to the `jobshop-quote-production` environment
(Settings -> Environments).

## What a run does

1. Lint, typecheck, unit and worker tests, `scripts/provision.test.mjs` (skippable for a commit
   jobshop-quote-ci already passed), then `pnpm build`.
2. Checks the Cloudflare token, picks the URL: `https://<JOBSHOP_DOMAIN>` (default
   `jobshop-quote.marisstella.app`, 2026-11-27) when its zone is on the account and the token can reach
   it, else `https://jobshop-quote.<account subdomain>.workers.dev` with a warning.
3. `scripts/provision.mjs` creates the D1 database and the R2 bucket if missing (`wrangler deploy`
   does not) and writes `dist/jobshop_quote/wrangler.deploy.json` (the Cloudflare Vite plugin names the
   build folder after the worker, with an underscore) with the database id. **Without R2** (not
   enabled on the account, or the token refused on it with "Authentication error [code: 10000]") the run
   warns and deploys with no bucket binding: RFQ files, logos and sent quote PDFs then go to D1's
   `file_blobs` table in 1 MiB chunks (`src/worker/ports/file-store.ts`) and `/api/health` answers
   `"files": "d1"`. Once a later deploy binds the bucket, new files go to R2 (`"files": "r2"`) and the
   ones already in D1 are still read from there, so nothing has to be copied (2026-11-27).
4. Applies D1 migrations **before** the new code goes live, so migrations must stay backward
   compatible.
5. Syncs `billing/paddle-catalog.json` to Paddle with the Paddle key (`JOBSHOP_BILLING_API_KEY`, else
   the shared `BILLING_API_KEY` / `PADDLE_API_KEY`) and reads the price ids back (never pasted by hand);
   then sets up the notification destination and the `/pay` checkout page's client-side token
   ([BILLING.md](BILLING.md), "Turning it on"). Skipped on a workers.dev address.
6. `wrangler deploy` with `APP_ENV=production`, `APP_URL`, `EMAIL_FROM`, `BILLING_PROVIDER` and
   `INBOUND_EMAIL_DOMAIN`. `LLM_MODEL` (`claude-haiku-5-5`) and the LLM spend caps come from
   `wrangler.jsonc`.
7. Copies the non-empty secrets to the Worker, then generates `AUTH_SECRET` once if the Worker has
   none (stored only on the Worker; it never overwrites one).
8. Smoke test: `<APP_URL>/api/health` must answer `ok: true, app: "jobshop-quote"`; `email: false` is
   a warning, because with verification required in production nobody can finish signing up without
   mail.

Roll back with `pnpm exec wrangler rollback <version-id> --name jobshop-quote` (the run summary prints
the version id). A rollback does not undo a migration.

Checked locally on 2026-11-25 without credentials: `pnpm build`, then
`node scripts/provision.mjs --dry-run --write-config dist/jobshop_quote/wrangler.deploy.json` and
`pnpm exec wrangler deploy --dry-run --config dist/jobshop_quote/wrangler.deploy.json` list every
binding above. The workflow itself has not run yet.

## Settings

| Name | Kind | Needed for |
| --- | --- | --- |
| `CLOUDFLARE_API_TOKEN` | secret | every run: Workers Scripts, D1 and R2 edit (plus Zone Read, DNS and Workers Routes edit for a custom domain). Shared with grants and payapps. |
| `CLOUDFLARE_ACCOUNT_ID` | secret or variable | every run |
| `JOBSHOP_DOMAIN` | variable | custom host; default `jobshop-quote.marisstella.app` (2026-11-27). If the token cannot read that zone the run warns and deploys on workers.dev |
| `JOBSHOP_EMAIL_FROM` | variable | sender; default `Job Shop Quote <no-reply@marisstella.app>`, domain onboarded to Email Service ([EMAIL.md](EMAIL.md)) |
| `JOBSHOP_ANTHROPIC_API_KEY` | secret | AI extraction of RFQs. The workflow in this repository reads only this name (no fallback to the shared `ANTHROPIC_API_KEY`, so the spend is an explicit choice). Without it, "Extract with AI" answers 503 and the rest of the app works. |
| `JOBSHOP_AUTH_SECRET` | secret | optional; overrides the generated one |
| `JOBSHOP_BILLING_PROVIDER` | variable | `paddle` turns checkout on once the host is approved in Paddle; default `none` ([BILLING.md](BILLING.md)) |
| `JOBSHOP_BILLING_API_KEY` | secret | optional: the shared `BILLING_API_KEY` / `PADDLE_API_KEY` is used when unset |
| `JOBSHOP_BILLING_WEBHOOK_SECRET` | secret | optional: the deploy creates the destination and its secret when unset |
| `JOBSHOP_BILLING_PRICE_IDS` | secret | fallback only, when the catalog sync fails |
| `JOBSHOP_INBOUND_EMAIL` | variable | `on` makes the deploy apply `email-routing.json` (Email Routing on `rfq.marisstella.app`, subaddressing, the rule `rfq@` → this worker) and then turn RFQs by email on; a failed setup leaves them off ([EMAIL.md](EMAIL.md), "Routing as code") |
| `CLOUDFLARE_EMAIL_ROUTING_TOKEN` | secret | for that step: Zone → Email Routing Rules Edit, Zone Settings Edit, DNS Read on the zone; falls back to the deploy token |
| `JOBSHOP_QBO_CLIENT_ID`, `JOBSHOP_QBO_CLIENT_SECRET` | secrets | QuickBooks Online: the owner's Intuit developer app ([QUICKBOOKS.md](QUICKBOOKS.md)); without them the QuickBooks cards say "not available yet" |
| `JOBSHOP_QBO_TOKEN_KEY` | secret | 32+ random characters the stored Intuit tokens are encrypted under; rotating it disconnects every shop |
| `JOBSHOP_QBO_ENVIRONMENT` | variable | `sandbox` (default) or `production`; the redirect URI is set to `<APP_URL>/api/integrations/quickbooks/callback`, which must be registered on the Intuit app |
| `JOBSHOP_INBOUND_EMAIL_DOMAIN` | variable | only for a domain routed by hand (an apex catch-all to the worker); the routing step's domain wins |

`BILLING_PROVIDER` and `INBOUND_EMAIL_DOMAIN` go to the Worker as vars, not secrets: Cloudflare
refuses a secret with the same name as a var, and `wrangler.jsonc` declares them. `FAKE_EXTERNALS` is
stripped from the deploy config so the offline demo can never reach production.

## Before strangers sign up

- Owner: the Terms, Privacy, Refund and Acceptable Use pages are live in the app (`docs/legal/*.md`,
  served at `/legal/:key`, accepted once per user) with the operator (Maris Stella Labs LLC, Colorado) and
  contact email filled in; launch authority is `docs/legal/OPERATOR.md` at the repository root. After any change in substance, run `node docs/legal/sync-documents.mjs` and bump
  `POLICY_VERSION` in `src/shared/legal.ts` so every user is asked to accept the new version.
- Done 2026-11-27: the workflow ran (46013246899, 46018975911), `/api/health` reports `email: true`,
  and the host is the default `jobshop-quote.marisstella.app` (`JOBSHOP_DOMAIN` unset).
- Owner: approve `jobshop-quote.marisstella.app` in Paddle's Website approval, then set
  `JOBSHOP_BILLING_PROVIDER=paddle`; the deploy does the key, destination and checkout page itself
  (docs/BILLING.md, "Turning it on").
- Owner, optional: an Intuit developer app and the three `JOBSHOP_QBO_*` secrets for QuickBooks
  Online invoices (docs/QUICKBOOKS.md, "Turning it on").

## Differences from payapps

- Without R2 both deploy; payapps turns attachments off (uploads answer 503), Job Shop Quote keeps
  its files in D1, because RFQ intake and "Mark sent" cannot work without them.
- An Anthropic key is synced (payapps calls no LLM); the app's own key wins over the shared one.
- `INBOUND_EMAIL_DOMAIN` is set as well as the QuickBooks settings (same names as payapps', each app
  with its own Intuit keys and token key).
- `BILLING_PROVIDER` is read from a variable only, not also from a secret of the same name.
