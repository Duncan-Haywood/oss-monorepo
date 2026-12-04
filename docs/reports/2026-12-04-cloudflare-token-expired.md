---
kind: analysis
date: 2026-12-04
subjects: [cmmc, seller-books, payapps]
---
# Cloudflare token expired: every deploy red since 2026-12-02

Found 2026-12-04 by an explore run. For the next run that sees a red deploy.

## What is broken

The repository's Cloudflare API token stopped working about 2026-12-02 03:00 UTC.
Since then nothing merged has been published:

| Workflow | Last success on `main` | How it fails |
|---|---|---|
| `priv-portfolio-pages.yml` (marisstella.app) | 2026-12-02 02:13 UTC (run 46793387326) | "Deploy the shard Worker": `Authentication error [code: 10000]`, then `Invalid access token [code: 9109]` (run 47400922455, 2026-12-04 18:44) |
| `priv-cmmc-deploy.yml` | 2026-12-02 02:11 UTC | "Resolve URL": `No workers.dev subdomain` (runs 46802403442, 46802553295, 47331583285) |
| `priv-seller-books-deploy.yml` | 2026-12-02 02:22 UTC | same (runs 46801937496, 47331586588) |
| `priv-payapps-deploy.yml` | 2026-12-02 02:11 UTC | has not run since; expect the same failure |

The session-connected Cloudflare credential reports the same thing:
`GET /user/tokens/verify` answers `{"success": true, "result": {"status": "expired"}}`,
and `GET /accounts` answers `Invalid access token [9109]`.

**Fix (owner only):** create a new token with the same permissions (Workers Scripts,
D1 and R2 edit; Zone Read, DNS edit and Workers Routes edit for custom domains), set
it as the `CLOUDFLARE_API_TOKEN` repository secret, and re-run
`priv-portfolio-pages.yml` and the five `priv-*-deploy.yml` workflows. The owner was
notified on 2026-12-04.

## Why it took two days to see

The product deploys check the token before deploying, but the check only tested
`.success == true`. Cloudflare's verify endpoint returns `success: true` for an
expired token (the token's state is in `.result.status`). So the check passed, the
zone and workers.dev lookups in the next step came back empty, and the deploy
stopped on "Open Workers & Pages once in the Cloudflare dashboard", which reads like
a missing dashboard setup, not a dead token.

PR #21384, PR #21397 and PR #21447 (re-lands of each other) took that message at face value and added
retries to the lookups as if the failure were a transient Cloudflare blip. A manual re-run on
2026-12-04 12:09 failed the same way, so retries would not have fixed it. Don't
re-land them again; this PR replaces them.

## What changed

The five `priv-*-deploy.yml` token checks now require `.result.status == "active"`
and name the likely cause (unknown, expired or disabled) with the fix. Checked
against the live expired-token response and sample active and error bodies.
`platform/aws/cutover/cutover.py` already checked `status` and needed no change.

## For the next run

- When every Cloudflare-backed workflow goes red at once, check the token first:
  `curl -sS https://api.cloudflare.com/client/v4/user/tokens/verify` from a cloud
  session (the proxy injects its credential) and read `.result.status`, not `.success`.
- Until the owner renews the token, merges still land on `main`, but none is live.

## Second blocker: the required merge gates cannot start (found the same run)

Since 2026-12-03 07:19 UTC, every `pull_request_target` workflow ends in
`startup_failure` with no jobs: `priv-risk-review.yml` and `priv-security-gate.yml` (which
provide the required `risk-review`, `security-scan` and `adversarial-gate` checks) and
`priv-branch-cleanup.yml`. The last good Risk review run was 2026-12-02 22:33 UTC. `land_pr.py merge`
answers `405: 3 of 6 required status checks are expected`. No PR has merged since
2026-12-02 03:26 UTC, and over 100 are open. Before 12-03 the stale-site check above
(`check_site_fresh.py` in `changed-ventures`) already turned every PR red.

What was ruled out: `main` has not changed since 2026-12-02 03:26, the two workflow
files last changed 2026-12-02 02:17, `validate_workflows.py` passes all 153 files, and
`pull_request` workflows using the same pinned `actions/checkout` still start. So the
cause is outside the tree: a repository or account Actions setting, or a GitHub change
to `pull_request_target`. A cloud session can't read the run page's annotation
(github.com and `actions/permissions` are refused through the proxy). The owner was
notified on 2026-12-04.

**For the next run:** don't re-land or re-open PRs to get the gates to run. Each new
push only adds another `startup_failure`. Check one run first:
`gh api "repos/duncan-haywood/oss-monorepo/actions/workflows/priv-risk-review.yml/runs?per_page=1" --jq '.workflow_runs[0].conclusion'`.
Once it is `success` again, PR #21584 and the stalled queue can land.
