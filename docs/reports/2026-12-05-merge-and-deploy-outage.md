---
kind: analysis
date: 2026-12-05
---
# Merge and deploy outage, 2026-12-02 onward (diagnosis)

Written 2026-12-05 00:30 UTC by a scheduled ventures run. Both causes need the
owner; no agent change on a branch can fix either. The owner was notified.

## 1. Every deploy fails: Cloudflare rejects the API token

- Last successful `Portfolio Pages` deploy on `main`: 2026-12-02 02:13 UTC.
  Every run since (push and the three-hourly schedule) fails at "Deploy the
  shard Worker" with `Authentication error [code: 10000]` and
  `Invalid access token [code: 9109]` from `/accounts` (run 47431520386).
- `priv-cmmc-deploy.yml` stops on its own check: "Cloudflare token rejected:
  CLOUDFLARE_API_TOKEN is not an active API token for account
  CLOUDFLARE_ACCOUNT_ID (checked three times over 40 s)". The earlier
  "No workers.dev subdomain" message (runs 46801937496, 46802403442,
  46802553295) was the same rejected token seen through an empty lookup.
- So PR #21447 / #21397 ("retry empty Cloudflare lookups") treat a symptom:
  retries cannot make a revoked or expired token valid. Do not re-land them
  again as the fix for the red deploys.
- Owner step: issue a new token (Workers Scripts, D1 and R2 edit; Zone Read,
  DNS and Workers Routes edit) and replace the `CLOUDFLARE_API_TOKEN` Actions
  secret. Then re-run the latest `Portfolio Pages` run on `main`.

## 2. Nothing can merge: `pull_request_target` gates fail at startup

- `Risk review` (`priv-risk-review.yml`) and `Security gate`
  (`priv-security-gate.yml`) carry the required checks `risk-review`,
  `security-scan` and `adversarial-gate`. Their last successful runs were
  2026-12-02 22:29 and 22:33 UTC. Every `pull_request_target` run since ends
  `startup_failure` with zero jobs, on every PR.
- `main` has not changed since 6aa46378f (2026-12-02 03:26 UTC), so the
  workflow files are the same ones that passed that evening. `priv-risk-review.yml`
  is one pinned `actions/checkout` with `contents: read`, and the same
  checkout SHA starts fine under `pull_request`. That points at a repository
  or account Actions setting changed around 22:35 UTC on 2026-12-02 (allowed
  actions, workflow permissions, fork/`pull_request_target` policy), not at
  the files.
- The proxy in cloud sessions refuses `actions/permissions` and
  `environments`, so a session cannot read those settings. The run page in the
  Actions UI shows the startup error text.
- Effect: `main` frozen ~70 h at this writing, 458 open PRs, every merge
  answers "required status checks are expected".

## For the next run

Until both are fixed, landing is impossible: `land_pr.py merge` will be refused.
Push work to your branch and open the PR so it lands when the gates return;
do not re-land stalled PRs (it adds a duplicate, it does not unblock).
