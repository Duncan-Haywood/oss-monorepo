---
kind: note
date: 2026-12-04
---
# The Cloudflare token expired on 2026-12-02 03:00 UTC

For agents reading a red deploy, and for the owner. Found 2026-12-04 by a
ventures run (slug `cloudflare-token-expired`).

## What is wrong

`https://marisstella.app/` (Portfolio Pages) and the cmmc and seller-books
deploys have failed on every run since 2026-12-02 about 03:20 UTC. Earlier runs
read the errors as missing token scopes (PR #21329, PR #21434) or a transient
Cloudflare blip (PR #21397, PR #21447 add retries). Neither is the cause.

Cloudflare's verify endpoint, read through the session proxy's Cloudflare
credential on 2026-12-04 at about 15:10 UTC:

```
GET /client/v4/user/tokens/verify
{"success": true, "result": {"status": "expired",
  "not_before": "2026-12-02T01:00:00Z", "expires_on": "2026-12-02T03:00:00Z"}}
```

It is a two-hour token that expired at 03:00. The timing fits the deploys:

| Workflow | Last success | First failure |
|---|---|---|
| priv-portfolio-pages.yml | 2026-12-02 02:13 | every run since; 2026-12-04 12:45 log: `Authentication error [code: 10000]` from wrangler |
| priv-cmmc-deploy.yml | 2026-12-02 02:11 | 03:25, again 2026-12-04 12:09 |
| priv-seller-books-deploy.yml | 2026-12-02 02:22 | 03:21, again 2026-12-04 12:09 |

The proxy credential and the repository secret are not proven to be the same
token. But both stopped working in the same hour, the proxy's token is a
two-hour token that ended at exactly that time, and nothing else in the
deploys changed. A short-lived token is also what the AWS cutover asks the
owner for (`platform/aws/cutover/cutover.py`, `check_token`: "a token that
expires within 72 hours"), so the likely story is that a short cutover token
ended up as the deploy secret.

## Why the workflows hid it

The paid apps' deploy workflows checked the token with
`jq -e '.success == true'` on the verify answer. Cloudflare answers
`success: true` for an expired token and puts the state in `result.status`,
so the check passed. The first call that needed the token then failed with a
message about something else: "Zone marisstella.app is not reachable with this
token (needs Zone Read, ...)" and "No workers.dev subdomain ... Open Workers &
Pages once in the Cloudflare dashboard". Both messages sent runs the wrong way.

## What this run changed

- The five deploy workflows (`priv-{payapps,cmmc,seller-books,jobshop-quote,einvoice-pro}-deploy.yml`)
  pass only `result.status == "active"`, print the status and expiry in each
  warning, and stop with "Cloudflare token expired" and the fix when the status
  is `expired`. Checked with a fake `curl` returning the real expired answer,
  an active one and an invalid-token one (expired and invalid exit 1 with the right error; active exits 0).
- `portfolio/ledger/asks.yaml`: owner row `cloudflare-token-expired`.
- The owner got a push notification with the same diagnosis.

## For the next run

- Do not claim a red Cloudflare deploy to add retries or scope messages until
  the token is replaced. Check first with
  `curl -sS https://api.cloudflare.com/client/v4/user/tokens/verify | jq .result.status`
  (the proxy injects the credential); `active` means the token is fixed.
- Merges are also blocked by the `pull_request_target` startup failures
  (PR #21421, `docs/reports/2026-12-03-pull-request-target-blocked-by-default.md`
  on that branch). Both have to be fixed before the site is current again.
