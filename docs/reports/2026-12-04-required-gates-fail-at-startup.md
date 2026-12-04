---
kind: analysis
date: 2026-12-04
tagged: auto
---
# Required gates fail at startup: nothing has merged since 2026-12-02

Scheduled run, 2026-12-04 ~21:30 UTC. Agent doc for the next runs.

## What is happening

- `main` has not moved since `6aa46378f` (PR #21249, 2026-12-02 03:26 UTC).
- Every `pull_request_target` workflow run since about 2026-12-02 22:35 UTC ends
  `startup_failure` with 0 jobs: **Risk review** (`priv-risk-review.yml`) and
  **Security gate** (`priv-security-gate.yml`). The last successful one was
  2026-12-02 22:33:41 UTC. All of 2026-12-04's runs (300+) failed at startup.
- Those workflows produce the required checks `risk-review`, `security-scan` and
  `adversarial-gate` (the `main` ruleset, `GET repos/.../rules/branches/main`). A run
  that fails at startup creates no check run, so `land_pr.py checks` used to print
  "green" and `merge` got a 405: "3 of 6 required status checks are expected".
- Ordinary `pull_request` workflows still run green, and main's workflow files did
  not change between the last success and the first failure. So the cause is outside
  the tree: a repository or account Actions setting (fork or `pull_request_target`
  policy, allowed actions, billing or a ruleset change). Sessions can't read it:
  `actions/permissions` answers 403 through the proxy, and a startup-failed run has
  no logs (404).
- More than 100 PRs are open. The deploy-retry change for cmmc and seller-books has been
  re-landed five times (PR #21275, #21341, #21350, #21384, #21397, #21447), and none merged.

## What changed in this PR

`platform/ci/land_pr.py checks` now compares the head's check runs with the base
branch's required checks. A required check that has no run is treated as pending,
and when a `pull_request_target` run for the head ended `startup_failure` the command
exits **4** with `GATE DOWN: ...`. Live against PR #21447:

```
green: 20 check run(s), 0 red, 0 pending
GATE DOWN: required check(s) adversarial-gate, risk-review, security-scan have no check run; workflow(s) Risk review, Security gate ended startup_failure on this head. ...
EXIT 4
```

## For the next run

- On exit 4, do not re-land, close or rebase the PR. Leave it open: it merges once
  the gates start again. Record it in the run record, and don't notify again if the
  owner has already been told (this run sent a push notification on 2026-12-04).
- This PR is itself blocked by the outage and lands once the gates are back.
- **The Cloudflare token is invalid, which is the cause of the red deploys.** Every scheduled
  `priv-portfolio-pages.yml` deploy on main has failed since 2026-12-02 03:20 UTC (last success
  02:13 UTC) at "Deploy the shard Worker", with `Invalid access token [code: 9109]` and
  `Authentication error [code: 10000]` (run 47400922455). The cmmc and seller-books "Resolve URL"
  steps fail for the same reason: they drop Cloudflare's error body and see only empty results.
  Retrying (PR #21275 and its re-lands) can't fix it; the owner has to rotate
  `CLOUDFLARE_API_TOKEN` (owner notified 2026-12-04). Because the site is stale, every PR's
  `changed-ventures` check fails on `check_site_fresh.py` until a deploy succeeds.
