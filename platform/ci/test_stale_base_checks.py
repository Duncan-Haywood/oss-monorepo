#!/usr/bin/env python3
"""Tests for stale_base_checks: which PRs a merge of main would turn green after a required check is fixed.

If the buckets were wrong, `--update` would write to a fork's branch, start CI
on PRs whose other checks are red too, or merge main into PRs that would only
fail the still-broken check again.
"""

import datetime as dt
import unittest

import stale_base_checks as sbc

FIXED = dt.datetime(2026, 12, 2, 10, tzinfo=dt.timezone.utc)


def pr(n, fork=False, draft=False):
    return {"number": n, "title": f"pr {n}", "draft": draft,
            "head": {"sha": f"s{n}", "repo": {"full_name": "x/r" if fork else "o/r"}},
            "base": {"repo": {"full_name": "o/r"}}}


def run(name, conclusion, at="2026-12-02T05:00:00Z", started=None):
    return {"name": name, "conclusion": conclusion, "completed_at": at, "started_at": started or at}


GATE_RED_EARLY = run("adversarial-gate", "failure", "2026-12-02T05:00:00Z")
GATE_RED_LATE = run("adversarial-gate", "failure", "2026-12-02T11:00:00Z")
OK = run("validate", "success")


class Classify(unittest.TestCase):
    def test_red_before_fix_is_stale(self):
        self.assertEqual(sbc.classify(pr(1), [GATE_RED_EARLY, OK], "adversarial-gate", FIXED), "stale")

    def test_red_after_fix_is_current(self):
        self.assertEqual(sbc.classify(pr(1), [GATE_RED_LATE, OK], "adversarial-gate", FIXED), "current")

    def test_other_red_checks(self):
        runs = [GATE_RED_EARLY, run("validate", "failure")]
        self.assertEqual(sbc.classify(pr(1), runs, "adversarial-gate", FIXED), "other")

    def test_green_gate_is_skipped(self):
        self.assertIsNone(sbc.classify(pr(1), [run("adversarial-gate", "success"), OK], "adversarial-gate", FIXED))

    def test_fork_is_never_listed(self):
        self.assertIsNone(sbc.classify(pr(1, fork=True), [GATE_RED_EARLY], "adversarial-gate", FIXED))

    def test_latest_run_of_a_name_wins(self):
        # validate failed once, then passed on a re-run: only the gate is red.
        runs = [GATE_RED_EARLY, run("validate", "failure", started="2026-12-02T04:00:00Z"),
                run("validate", "success", started="2026-12-02T06:00:00Z")]
        self.assertEqual(sbc.classify(pr(1), runs, "adversarial-gate", FIXED), "stale")

    def test_timed_out_counts_as_red(self):
        self.assertEqual(sbc.classify(pr(1), [run("adversarial-gate", "timed_out")], "adversarial-gate", FIXED), "stale")


class Sort(unittest.TestCase):
    def test_buckets(self):
        prs = [pr(1), pr(2), pr(3), pr(4, fork=True), pr(5)]
        runs = {"s1": [GATE_RED_EARLY], "s2": [GATE_RED_LATE], "s3": [GATE_RED_EARLY, run("e2e", "failure")],
                "s4": [GATE_RED_EARLY], "s5": [OK]}
        b = sbc.sort_prs(prs, runs.get, "adversarial-gate", FIXED)
        self.assertEqual([r["number"] for r in b["stale"]], [1])
        self.assertEqual([r["number"] for r in b["current"]], [2])
        self.assertEqual([r["number"] for r in b["other"]], [3])
        self.assertEqual(b["other"][0]["failing"], ["adversarial-gate", "e2e"])

    def test_freeze_warning(self):
        rows = [{"number": n, "sha": f"s{n}", "title": "t", "draft": False, "failing": ["g"]}
                for n in range(sbc.FREEZE_AT)]
        text = sbc.render({"stale": [], "current": rows, "other": []}, "g", FIXED, "test")
        self.assertIn("main is frozen", text)
        text = sbc.render({"stale": [], "current": rows[:1], "other": []}, "g", FIXED, "test")
        self.assertNotIn("main is frozen", text)


class Update(unittest.TestCase):
    def test_pins_head_and_caps(self):
        calls = []

        def put(path, body):
            calls.append((path, body))
            return (202, {}) if len(calls) == 1 else (422, {"message": "expected head sha didn't match"})

        rows = [{"number": n, "sha": f"s{n}"} for n in (7, 8, 9)]
        out = sbc.update(rows, "o/r", limit=2, put_=put)
        self.assertEqual(calls, [("/repos/o/r/pulls/7/update-branch", {"expected_head_sha": "s7"}),
                                 ("/repos/o/r/pulls/8/update-branch", {"expected_head_sha": "s8"})])
        self.assertIn("main merged in", out[0][1])
        self.assertIn("re-land", out[1][1])


class WorkflowTime(unittest.TestCase):
    def test_reads_git_log(self):
        class P:
            returncode, stdout = 0, "2026-12-02T02:17:17+00:00\n"
        got = sbc.workflow_changed_at("w.yml", run=lambda *a, **k: P())
        self.assertEqual(got, dt.datetime(2026, 12, 2, 2, 17, 17, tzinfo=dt.timezone.utc))

    def test_no_commit(self):
        class P:
            returncode, stdout = 0, ""
        self.assertIsNone(sbc.workflow_changed_at("w.yml", run=lambda *a, **k: P()))


if __name__ == "__main__":
    unittest.main()
