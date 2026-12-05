# Every `pull_request_target` workflow fails at startup, so no PR can merge

Found 2026-12-04 by the red-team run on PR #21568.

- Since about **2026-12-02 23:15 UTC**, every run of the five `pull_request_target`
  workflows (`priv-risk-review.yml`, `priv-security-gate.yml`,
  `priv-agent-pr-auto-merge.yml`, `priv-branch-cleanup.yml`, `workflow-self-audit.yml`)
  ends with `conclusion: startup_failure`. That is 100 of 100 runs on 2026-12-03 and every
  run checked on 2026-12-04. `pull_request` workflows still run and pass.
- `risk-review`, `security-scan` and `adversarial-gate` are required checks, so the merge
  API answers 405 ("Required status check \"risk-review\" is expected") for every PR.
  `main` has not moved since 2026-12-02 03:26 UTC, and 100+ PRs are open.
- None of those workflow files changed on `main` after the failures began, so the cause is
  most likely a repository or account setting (Actions policy for `pull_request_target`,
  allowed actions, or billing), not a file. A cloud session cannot read
  `repos/.../actions/permissions` (the proxy refuses it), so this needs the owner.

**Owner action:** open any recent "Risk review" run in the Actions tab. GitHub shows
the startup error there, and the API does not return it. Fix the setting it names.
Do not bypass the required checks.
