# Security track, prompt 0

A run lands here when `python3 platform/ci/security_next.py --claim` claimed a
code-scanning alert (`prompt.md`, step 0). The track exists so these runs are
recorded as security work: before it, 25 security-fix records from 2026-11-20
to 29 were filed under ventures, process or quality, whichever the draw
happened to name, and counted toward those prompts' measurements. It is never
drawn (weight 0); `--track security` and a starting message about a
code-scanning alert reach it. The guardrails in
[`prompts/goals.md`](../goals.md) apply as on every track.

## The work

1. Read the alert file the claim named
   (`git show origin/security-alerts:alerts/<n>.md`). It gives the rule, the
   location and the scanned commit. Check `git diff --stat <scanned> origin/main
   -- <path>` first: a fix merged since the scan means the alert is already
   gone, and the run moves on to the next alert or to step 1.
2. Fix the cause, not the line: the same rule in the same file or a sibling
   file usually needs the same change (the claim batches those for you; a caller elsewhere: `--also N ...`).
   Never suppress the rule. An alert you read and judge harmless goes in
   `platform/security/codeql-triage.json` with its reason instead.
   Describe the flagged text in that reason, your record and the PR, never
   quote it: the full-repo scan reads every file, so a quoted literal raises
   a fresh alert (#1804, #1805 and #1807 on 2026-11-30 were notes about #1612
   quoting its URL; `promptctl.py validate` now refuses that one in records).
3. Add or extend a test that fails without the fix when the code is product or
   CI code; a test-only finding needs none.
4. Land it as `land-your-work.md` says. Your PR must pass the
   `codeql gate (...)` jobs, which fail on a finding on a line you wrote.

A security fix rarely carries a post; say so in the record's `deviations`.
Time left after the fix goes to the next alert (`--claim` again), then to
step 1 of `prompt.md`.
