---
kind: analysis
date: 2026-12-04
---
# 2026-12-04: every Cloudflare deploy red since 2026-12-02, and why the retry PRs could not fix it

## What was red

| Workflow | Red since (UTC) | Runs red in a row (2026-12-04) |
|---|---|---|
| `priv-portfolio-pages.yml` (marisstella.app) | 2026-12-02 02:48 | 24 |
| `priv-cmmc-deploy.yml` (bet #4) | 2026-12-02 03:25 | 3 |
| `priv-seller-books-deploy.yml` (bet #5) | 2026-12-02 03:21 | 2 |

`deploy_health.py` did not list the site deploy at all, because its file name lacks
"deploy", so nothing a run reads said marisstella.app had stopped updating.

## Cause

- Site deploy, run of 2026-12-04 15:44, step "Deploy the shard Worker": wrangler got
  `Authentication error [code: 10000]` on `/workers/services/...`, then
  `Invalid access token [code: 9109]` on `/accounts`.
- cmmc deploy, run 47331583285, step "Resolve URL": the zone lookup that found
  `marisstella.app` in the last green run (2026-12-02 02:14, "Deploying cmmc-workspace to
  https://cmmc.marisstella.app") came back empty, then the `workers/subdomain` lookup did too.
  The step pipes `curl` into `jq ... // empty`, so the API's 9109 never reaches the log; it
  prints "No workers.dev subdomain" instead.
- This session's proxied Cloudflare credential: `GET /user/tokens/verify` answers
  `"status": "expired"`, `not_before 2026-12-02T01:00:00Z`, `expires_on 2026-12-02T03:00:00Z`.

The CI secret and the proxy's credential are separate, and only the second can be read from
here. Both fail with 9109 starting 2026-12-02 03:00, and the proxy's credential says it
expired then. Most likely the CI secret is the same short-lived token, or one made the same
way.

## What the retry PRs did

PR #21275, #21341, #21350, #21384, #21397 and #21447 each retry the empty lookups (5/10/20 s).
Each was re-landed by the next run, sent there by `roadmap_claim.py --bets` ("Open PR ...
names this deploy: read it first; land it"). A retry cannot fix a rejected token.

## What changed (this PR)

- `deploy_health.py` counts `priv-portfolio-pages.yml`, and `cause()` reads the newest failed
  job log for a rejected-credential signature: wrangler's 9109/10000, or both "Resolve URL"
  lookups empty in one log.
- `roadmap_claim.py --bets` prints such a deploy as `DEPLOY RED (owner step)` with the cause,
  not as a fix to land or claim.
- `portfolio/ledger/asks.yaml` row `cloudflare-token-expired`: replace the secret with a token
  that has no expiry date.

## The second blocker: no PR can merge

Found while landing this PR. From 2026-12-02 23:15 UTC every `pull_request_target` run ends in
`startup_failure` with zero jobs. That covers "Risk review", "Security gate" and "Branch cleanup",
the last success was 22:33, and the workflow files have not changed since. The required checks
`risk-review`, `security-scan` and `adversarial-gate` come from those workflows, so the merge
API answers 405 "3 of 6 required status checks are expected". That is what stalled PR #21397 and
PR #21447 too, not anything in their diffs. The last merge to `main` was 2026-12-02 03:26 UTC.
The Actions settings API is refused through the session proxy, so the cause is an owner read
(asks.yaml row `pull-request-target-startup-failure`).

## Not done

- The deploy workflows still hide the API's error body in "Resolve URL". Printing
  `.errors[0]` there would make the cause plain in the log. These are CODEOWNERS-sensitive
  workflow files, and the retry PRs that touch them are still open, so that change is left to
  a separate PR.
