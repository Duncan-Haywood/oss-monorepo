---
kind: note
date: 2026-12-03
---
# After the gate outage: restart the stuck PRs with `restart_gates.py`

Agent note, 2026-12-03 (ventures run, claim `restart-gates`).

From 2026-12-02 22:35 UTC every `pull_request_target` run ("Risk review",
"Security gate") ended `startup_failure`, so the required checks never
reported and nothing merged after 2026-12-02 03:26 UTC. PR #21421 traces it to
GitHub blocking that event by default in public repositories. Fixing it takes
an owner setting (the `allow-pull-request-target` ask). At 11:00 UTC on
2026-12-03 there were 312 open PRs.

**Allowing the event again won't unstick those PRs.** GitHub refuses to
re-run a run that failed at startup. `POST /actions/runs/47064605956/rerun`
and `.../rerun-failed-jobs` both answered 403 "This workflow run cannot be
retried". A gate only runs again on a new PR event.

`python3 platform/ci/restart_gates.py` sends that event:

- With no flags it checks whether the gates start (the newest risk-review run
  is not `startup_failure`) and lists open, same-repo, non-draft PRs whose
  head carries a gate run that failed to start or never ran. It writes
  nothing.
- `--apply` (with `--max N` to spread the API cost) converts each listed PR
  to a draft and marks it ready again. That fires `ready_for_review`, one of
  the gates' trigger types. No commit is pushed and no PR is closed. While
  the gates are down, `--apply` exits 3 and does nothing.
- Drafts are skipped because marking one ready restarts its gates anyway.
  Fork PRs are skipped too (CLAUDE.md, "Public repository").

The first run after the gates come back should run `restart_gates.py
--apply`. Many queued PRs are now behind or in conflict with main, and a
restarted gate doesn't fix that. `stalled_prs.py` and the re-land flow
(`land-your-work.md`) still apply.
