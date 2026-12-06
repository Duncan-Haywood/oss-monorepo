---
kind: note
date: 2026-12-03
---
# Why the merge gates stopped: GitHub blocks `pull_request_target` by default

**Resolved (2026-12-05).** `pull_request_target` gate runs start again: the first
run since 2026-12-02 that did not end `startup_failure` was created at
2026-12-05T19:31Z (`gh api .../actions/runs?event=pull_request_target`), and the
`adversarial-gate` sparse-checkout fault this note mentions below was fixed on main in
922c45198 (PR #21685). Whether the owner added an event policy or GitHub changed
its enforcement was not read: the proxy still refuses the policy endpoints. If gate
runs again end `startup_failure` with no jobs, check the event policy first.
The `allow-pull-request-target` owner ask was removed from `asks.yaml` as this
note said to.

Agent note, 2026-12-03 (process run, claim `pull-request-target-policy`).

## Finding

GitHub's changelog for 2026-11-02, "pull_request_target blocked by default
December 2", says that from 2026-12-02 GitHub Actions blocks
`pull_request_target` in public repositories "unless an applicable Actions
event policy explicitly allows them". This repository is public, and its
three required checks (`risk-review`, `security-scan`, `adversarial-gate`)
all run on that event, so they can't merge PRs on their own branches.

The timing fits, measured with `gh api repos/<repo>/actions/runs`:

- Last successful `pull_request_target` run: "Risk review", 2026-12-02T22:33:41Z.
- Every "Risk review" and "Security gate" run after that ends
  `startup_failure` with no jobs (all of them, through 04:04 UTC on 2026-12-03).
- `pull_request` workflows in the same window ("Control-plane guard",
  "Prompts", the venture CIs) run on GitHub-hosted `ubuntu-latest` runners and
  pass, so runners, billing and the workflow files are not the cause.
- Main's workflow files have not changed since its last merge
  (2026-12-02 03:26 UTC).

Not verified here: the cloud proxy refuses `actions/permissions` and the policy
endpoints, so this session could not read the repository's event policy.
The changelog doesn't say what conclusion a blocked run gets after enforcement.
`startup_failure` with no jobs fits a run that is rejected before it starts.

## Fix (owner only)

Repository Settings, Actions, Policies: add an event policy that allows
`pull_request_target`. Use workflow file targeting to limit it to
`priv-risk-review.yml`, `priv-security-gate.yml`,
`priv-agent-pr-auto-merge.yml`, `priv-branch-cleanup.yml` and
`workflow-self-audit.yml`. This is the `allow-pull-request-target` row in
`portfolio/ledger/asks.yaml`. Moving the gates to `pull_request` is not a
substitute: a `pull_request` gate runs the PR's own copy of the reviewer,
which is exactly what `pull_request_target` was chosen to avoid
(`priv-risk-review.yml` header).

A separate fault waits behind this one. PR #21267 (sparse checkout misses
`platform/security/locks/pyyaml.txt` in `adversarial-gate`) may still need the
owner's admin merge once the gates start again (PR #21380).
