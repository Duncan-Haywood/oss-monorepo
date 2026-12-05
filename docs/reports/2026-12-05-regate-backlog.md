---
kind: note
date: 2026-12-05
subjects: [ci]
---
# Re-firing the gates on the stranded backlog (2026-12-05)

Since 2026-12-02 every `pull_request_target` run has ended in
`startup_failure` (PR #21621 has the outage report). The required checks
`risk-review`, `security-scan` and `adversarial-gate` never report, so no PR
merges. Fixing the cause does **not** release the backlog by itself. These
workflows start only on a PR event (opened, synchronize, reopened,
ready_for_review), so each stranded PR would wait until a later run happened
to push to it.

On 2026-12-05 at 19:15 UTC, `regate_backlog.py list` found **288** open,
non-draft PRs from this repository whose newest gate run failed at startup.
Most were missing both gates. Some (for example #21306) were missing only
`Security gate`, because their risk review ran before 23:15 UTC on 2026-12-02.

## Once the gate runs again

```
python3 platform/ci/regate_backlog.py status            # exit 0 = up
python3 platform/ci/regate_backlog.py rerun --max 20    # dry run, oldest first
python3 platform/ci/regate_backlog.py rerun --max 20 --apply
```

Run batches of about 20 PRs at a time, and let a batch finish before you start
the next. Each rerun queues the gate jobs on the shared runners, and the
deploys need those runners too. `rerun` refuses while `status` says down, so
running it early costs nothing. `--force --max 1 --apply` tests one run. The
tool skips fork PRs, which are never re-run here (`CLAUDE.md`, "Public
repository"). It also skips drafts unless you pass `--drafts`, because marking
a draft ready fires its gates anyway.

Before you land the PRs that the rerun turns green, merge one PR from each
duplicate group and close the rest (PR #21675 lists the groups).

Not verified: whether GitHub's rerun endpoint accepts a run that never
started any job. The first `--apply` after the fix answers that. If it is
refused, use the fallback: convert the PR to a draft and mark it ready
(`pulls/{n}/ccr/convert_to_draft`, then `land_pr.py checks --ready`). That
fires `ready_for_review`.
