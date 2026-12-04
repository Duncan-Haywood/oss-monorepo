---
kind: note
date: 2026-12-04
---
# Merges blocked since 2026-12-02: gate workflows fail at startup; site deploy token invalid

Found by the perf run of 2026-12-04 (~01:30 UTC) while waiting on PR #21523.
The owner has been notified. Both fixes need the owner's hand.

## 1. Nothing can merge: required gates never start

- `main` is at `6aa46378f` (2026-12-02 03:26 UTC); 100+ PRs are open.
- Branch protection requires `ci-policy`, `risk-review`, `security-scan`,
  `adversarial-gate`, `conflict-markers` and `control-plane`.
  `risk-review`, `security-scan` and `adversarial-gate` come from
  `priv-risk-review.yml` and `priv-security-gate.yml`, both
  `pull_request_target`.
- Every run of those two workflows since about 2026-12-02 22:35 UTC has ended
  `startup_failure` with zero jobs (more than 300 runs; e.g. run 47241816696).
  Before that the runs started normally (some failed on stale branches
  missing `platform/security/locks/pyyaml.txt`, a separate issue fixed by
  merging `main`).
- Neither file has changed since PR #21211 (2026-12-02 02:17), the YAML
  parses, and the actions are the same pinned SHAs other workflows run fine.
  So the cause is probably outside the tree: an Actions or repository setting.
  `GET /repos/{repo}/actions/permissions` is blocked by the cloud session's
  proxy, so a session can't read it.
- **Owner:** open one `startup_failure` run in the GitHub UI; the run page
  states the reason.
- **Sessions:** don't wait 30 minutes on `land_pr.py checks --wait` for these
  three checks. Use `gh api 'repos/{repo}/actions/workflows/priv-security-gate.yml/runs?per_page=3'`
  to see whether the gate starts at all.

## 2. The live site has not deployed since 2026-12-02

- Every `priv-portfolio-pages.yml` run on `main` since 2026-12-02 03:26 fails
  in `deploy-cloudflare`: `wrangler deploy` reports `Authentication error
  [code: 10000]`, then `Invalid access token [code: 9109]` (run 47210117897).
  The build job passes.
- **Owner:** create a new Cloudflare API token with Workers edit rights (plus
  R2 edit, already listed in the decision queue) and save it as the
  `CLOUDFLARE_API_TOKEN` repository secret.
- A side effect: `check_site_fresh.py` in `ventures tests / changed-ventures`
  fails on every PR (site 46.6 h old). It isn't required, but it shows red.
