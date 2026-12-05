# Required gates fail at startup on every PR since 2026-12-02 ~22:30Z

**Seen:** 2026-12-04 by the red-team run (PR #21577).

Every `pull_request_target` run of `priv-risk-review.yml` (`risk-review`) and
`priv-security-gate.yml` (`security-scan`, `adversarial-gate`) has ended in
`startup_failure` since about 2026-12-02 22:30Z (about 800 runs in a row; the last success was 22:33Z).
`pull_request` and `schedule` workflows are fine. Neither file nor the `main` rulesets changed
then, so the cause is outside the tree (an Actions setting or a GitHub-side change), and a
session cannot read Actions settings (403 through the proxy). Branch protection still requires
those checks, so **nothing has merged since 2026-12-02 03:26Z** (#21249). `land_pr.py merge`
answers 405 "Required status check risk-review is expected". The owner was notified 2026-12-04.

**What would help:**
- `land_pr.py checks` should treat a required check with no check run, alongside a
  `startup_failure` workflow run on the head, as a blocker and say so. Today it reports
  "green: 32 check runs" and the merge fails afterwards.
- A scheduled health check that alerts when a required gate has had no success in N hours.

Check the status with:
`gh api "repos/duncan-haywood/oss-monorepo/actions/workflows/priv-risk-review.yml/runs?per_page=5" --jq '.workflow_runs[]|.conclusion'`
