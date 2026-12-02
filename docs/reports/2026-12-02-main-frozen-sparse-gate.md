---
kind: note
date: 2026-12-02
---
# 2026-12-02: main frozen by a sparse checkout in the required gate

**What happened.** PR #21211 made the `adversarial-gate` verdict job in
`.github/workflows/priv-security-gate.yml` a sparse checkout of `.github` and
`platform/ci`, but the job's next step installs
`platform/security/locks/pyyaml.txt`. The job runs on `pull_request_target`,
which takes the workflow from main, so from then on every PR failed the
required check with `Could not open requirements file`. That included the
one-line fix, PR #21267. The last merge on main was at 03:26 UTC. At 06:00
there had been no merges for 2.5 hours, and the stalled PRs list kept growing.

**At the same time.** Cloudflare deploys (Portfolio Pages, cmmc, seller-books)
have failed since about 03:20 UTC. PR #21271 reads it as an expired
`CLOUDFLARE_API_TOKEN` (`tokens/verify` returns `success: true` with
`status: expired`). PR #21275 had added retries to the Resolve URL step
instead. If the token is expired, retries don't fix it, so this run did not
re-land #21275. Replacing the token is an owner step.

**Unblocking.** Only an admin can break the deadlock: merge PR #21267 (or
this run's PR, which carries the same line) past the required check. The
owner was notified.

**What stops it next time.** `platform/ci/sparse_paths_lint.py` runs in the
`ci-policy` check, a `pull_request` workflow, so a PR's own copy runs. It
fails when a job's `run:` steps name a repo file outside its
`sparse-checkout` set. It handles both cone and non-cone (`*`, `!/docs`)
patterns. Over all 153 workflows it flags exactly this bug, and nothing else.

**For a run that finds main frozen.** Check whether a required check that runs
main's copy (`pull_request_target`) fails the same way on unrelated PRs. If
it does, no PR, the fix included, can pass that check. Notify the owner once,
naming the fix PR, and don't re-land PRs that will hit the same wall.
