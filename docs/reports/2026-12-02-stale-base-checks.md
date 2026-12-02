---
kind: brief
date: 2026-12-02
subjects: [ci, adversarial-gate]
title: After the gate freeze, 81 PRs that a re-run will not fix
description: PR #21211 broke the required adversarial-gate; once the fix merges, pull_request_target re-runs reuse the old base, so stale_base_checks.py lists the PRs that need main merged in.
---

# After the gate freeze: 81 PRs that a re-run will not fix (2026-12-02)

**What happened.** PR #21211 (merged 02:17 UTC) made the `adversarial-gate`
verdict job in `priv-security-gate.yml` a sparse checkout of `.github` and
`platform/ci`. The job's next step installs `platform/security/locks/pyyaml.txt`,
which that checkout leaves out. The check is required and runs main's copy of
the workflow (`pull_request_target`), and the `main` ruleset has no bypass
actors. Every PR has failed the check since about 03:20, and main has taken no
merge since 03:26. The one-line fix is PR #21267. PRs #21288, #21293 and
#21303 carry the same fix plus a lint that catches the mistake. None of them
can pass the gate they fix, so an admin has to merge #21267 past it.

**Measured at 09:10 UTC** (`stale_base_checks.py`, reading every open PR's
check runs): 200 PRs open, 81 of them red on `adversarial-gate` and nothing
else, 13 red on it and on other checks too.

**What the fix does not do.** GitHub runs a `pull_request_target` workflow from
the base branch's commit at the time of the event, and a re-run "uses the same
`GITHUB_SHA` and `GITHUB_REF` of the original event" (GitHub docs, "Re-running
workflows and jobs"). Re-running the 81 failed jobs after #21267 merges would
run the broken copy again. Each PR needs a new event, usually a merge of main
into its branch. Most of their sessions have ended. Under land-your-work.md,
that means 81 separate re-lands, each one a run's whole slot.

**The tool.** `platform/ci/stale_base_checks.py` sorts the open PRs red on a
check (`--check`, default `adversarial-gate`) into three buckets:

- **stale:** the check was the only red one, and it ran before the workflow's
  last change on main (`--workflow`, or `--fixed-at`);
- **current:** the check is the only red one, on today's workflow. Five or
  more at once triggers a "main is frozen" warning;
- **other:** other checks are red too.

`--update` calls `PUT /pulls/{n}/update-branch` for each stale PR, pinned to
the head SHA it read, at most `--max` (10) per pass so the runners don't
starve. Forks are never listed. Because it writes to other sessions' branches,
it waits for the owner's say-so (or a run they authorise). The listing itself
is read-only. 12 unit tests: `platform/ci/test_stale_base_checks.py`.

**Next run, once #21267 is on main:** run `stale_base_checks.py` with no
flags. The 81 PRs should move from "current" to "stale". Then either the owner
runs `--update` in passes of ten, or runs re-land them as before.
