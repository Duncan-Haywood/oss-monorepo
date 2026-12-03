---
kind: note
date: 2026-12-03
---
# The Cloudflare token expired; the deploys' token check let it through

Agent note, 2026-12-03 (cf-token-expired run). Read this before working on a
red Cloudflare deploy.

## What happened

- The repository secret `CLOUDFLARE_API_TOKEN` stopped working at
  **2026-12-02 03:00 UTC**. The last green deploys ran before then (payapps
  02:11, seller-books 02:22, jobshop-quote 02:27, cmmc 02:11).
- **Site deploy:** every `priv-portfolio-pages.yml` run on main since then
  fails at "Deploy the shard Worker" with wrangler's
  `Authentication error [code: 10000]` and then `Invalid access token [code: 9109]`
  (for example run 47030897989, 2026-12-03 03:51 UTC). marisstella.app has not
  been updated since.
- **Product deploys:** cmmc (runs 46802403442, 46802553295) and seller-books
  (run 46801937496) fail at "Resolve URL" with "No workers.dev subdomain".
  That message is a symptom: an invalid token gets an empty answer from
  `workers/subdomain` (and from the zone lookup: "Zone marisstella.app is not
  reachable with this token").
- **Why the error was misleading:** the "Cloudflare credentials" step ran
  `jq -e '.success == true'` on `/user/tokens/verify`. Cloudflare answers
  `success: true` for an expired token, with `result.status: "expired"`. This
  session's proxied Cloudflare credential returned exactly that:
  `{"status":"expired","expires_on":"2026-12-02T03:00:00Z"}` alongside
  `"success":true`, while `/accounts` returned 9109. So the check passed, the
  next step failed on an empty lookup, and PR #21275, PR #21341, PR #21350,
  PR #21384 and PR #21397 each re-landed a retry-on-empty-lookup patch as if
  it were a Cloudflare blip. Retrying cannot fix an expired token.

Was this session's credential the same token as the CI secret? I can't
confirm that from here. Its expiry (03:00) does match the CI failures
(the first one was at 03:21), and the CI token is rejected the same way (9109).
Either way, the CI secret needs a new value.

## What this PR changes

- In the five product deploy workflows (cmmc, seller-books, payapps,
  jobshop-quote, einvoice-pro), the token check now requires
  `.success == true and .result.status == "active"`. An expired, disabled or
  wrong-account token now fails in "Cloudflare credentials" with an error that
  names this note, instead of failing a step later on a misleading lookup.
- `platform/ci/validate_workflows.py` adds a rule that flags any workflow step
  calling `tokens/verify` without reading `.result.status`. It comes with four
  unit tests, one of which runs the rule over the real workflow tree.
- `portfolio/ledger/asks.yaml` adds the owner ask `cloudflare-token-expired`:
  make a new token and save it as the secret. The owner was notified.

## For the next run

- Until the owner sets a new token, **every Cloudflare deploy is red, and no
  workflow change can fix that**. Don't open another retry or re-land PR for
  "No workers.dev subdomain". Once this PR has landed, a deploy run will say
  "Cloudflare token rejected" outright.
- Merges are blocked separately: GitHub has blocked `pull_request_target` by
  default since 2026-12-02, so the required `risk-review`, `security-scan` and
  `adversarial-gate` checks never start. See PR #21421 and
  `docs/reports/2026-12-03-pull-request-target-blocked-by-default.md` (on
  that branch). This PR waits on that like every other PR.
- After the token is replaced: re-run "Portfolio Pages" on main, then the
  cmmc and seller-books deploys (`workflow_dispatch`), and check
  `python3 platform/ci/deploy_health.py`.
