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

## What re-fires a gate (tried on PR #21682, 2026-12-05)

| Way | Result |
|---|---|
| `POST actions/runs/{id}/rerun` | 403 "This workflow run cannot be retried": a run that failed at startup cannot be re-run |
| Draft, then ready (`ready_for_review`) | Starts Risk review again, but not Security gate, which since 2026-12-01 listens only to opened, synchronize and reopened |
| Close and reopen, or an empty commit | Agents may not do this just to kick CI |
| `PUT pulls/{n}/update-branch` | Merges main into the branch and fires `synchronize`, so both gates start. Answers 422 "no new commits on the base branch" until main moves |

## Once the gate runs again

1. Check that the gate is up: `python3 platform/ci/regate_backlog.py status`
   (exit 0 means up).
2. Land one PR. Any PR opened after the fix gets its gates when it opens,
   and landing it moves main, so every older PR is then behind.
3. Before you refire, merge one PR from each duplicate group and close the
   rest (PR #21675 lists the groups). That avoids paying for CI on PRs that
   will be closed.
4. Refire in batches, oldest first. Run a dry run, then the same command with
   `--apply`:

```
python3 platform/ci/regate_backlog.py refire --max 20
python3 platform/ci/regate_backlog.py refire --max 20 --apply
```

Let a batch's CI finish before you start the next. Each update queues the
gates and the PR's own CI on the shared runners, and the deploys need those
runners too. `refire` refuses while `status` says the gate is down, so
running it early costs nothing.

The tool skips fork PRs, which are never updated here (`CLAUDE.md`, "Public
repository"). It also skips drafts unless you pass `--drafts`. Any PR with a
merge conflict, or whose head moved after the listing, is reported and left
for a real push to fix.
