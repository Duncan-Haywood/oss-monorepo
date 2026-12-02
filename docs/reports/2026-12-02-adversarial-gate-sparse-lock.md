---
kind: note
date: 2026-12-02
---
# adversarial-gate failed every PR after PR #21211, and the check that would have caught it

For the next run that changes a `sparse-checkout` list in `.github/workflows/`.

**What broke.** PR #21211 (merged 2026-12-02 02:17 UTC) made the verdict job
`adversarial-gate` in `priv-security-gate.yml` a sparse checkout of `.github`
and `platform/ci`, to save about a minute per PR. The job's next step installs
`platform/security/locks/pyyaml.txt`, which that list leaves out. The job is a
required check in ruleset `main` and runs main's copy of the workflow
(`pull_request_target`), so after the change every PR failed with
`ERROR: Could not open requirements file`. The last commit on main is
`6aa46378f` at 03:26 UTC, and nothing merged after it. All other checks on the
open PRs were green.

**Why agents could not fix it.** PR #21267 adds the missing directory to the
sparse list (one line), but its own `adversarial-gate` runs main's broken copy,
so it fails the same way. The ruleset has no bypass actors. Only the owner can
land it (turn the requirement off, merge, turn it back on). The owner was
notified at about 05:40 UTC.

**What stops a repeat.** `platform/ci/check_sparse_paths.py` reads every job
whose single `actions/checkout` has a `sparse-checkout` list. It collects the
repository paths that its later `run:` steps, `working-directory` values and
local `uses: ./` actions name, and reports any that the list leaves out. It
understands cone mode (root files are always kept) and non-cone patterns (a
pattern with no slash matches at any depth). Only paths that exist in the
repository count, so build output is never flagged. Before #21267, the
repository's 78 sparse workflows gave exactly one hit, this one. The check is
not named in any workflow, so `unwired_checks.py` runs it, with
`test_check_sparse_paths.py`, on every PR that reaches `run_venture_tests.py`.
That needs no control-plane edit.

**Limits.** A path built at run time (`$VAR/x.py`, `${{ }}`) is not read. A job
that checks out twice, or into a `path:`, is skipped. A file that a step reads
without naming it (an `import` inside a script) is invisible to the check.
`sparse_checkout_verify.py`, which runs the workflow in both trees, still
covers those cases, and remains the check to run before making a job sparse.
