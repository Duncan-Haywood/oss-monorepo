"""Tests for restart_gates.py with a fake `gh api` (no network)."""
import io
import unittest

import restart_gates as rg
from land_pr import ApiError

REPO = "o/r"
RISK, SEC = ".github/workflows/priv-risk-review.yml", ".github/workflows/priv-security-gate.yml"


def run(path, conclusion, at="2026-12-03T10:00:00Z", rid=1, status="completed"):
    return {"id": rid, "path": path, "conclusion": conclusion, "status": status, "created_at": at}


def pr(n, sha=None, draft=False, head_repo=REPO):
    return {"number": n, "draft": draft, "title": f"pr {n}",
            "head": {"sha": sha or f"sha{n}", "repo": {"full_name": head_repo} if head_repo else None}}


class FakeApi:
    def __init__(self, probe, prs, runs_by_sha):
        self.probe, self.prs, self.runs, self.calls = probe, prs, runs_by_sha, []

    def __call__(self, path, method="GET", fields=None):
        self.calls.append((method, path))
        if "/actions/workflows/" in path:
            return {"workflow_runs": self.probe}
        if "/pulls?state=open" in path:
            return self.prs if path.endswith("page=1") else []
        if "/actions/runs?head_sha=" in path:
            sha = path.split("head_sha=")[1].split("&")[0]
            return {"workflow_runs": self.runs.get(sha, [])}
        if method == "POST" and "/ccr/" in path:
            return {}
        raise ApiError(f"unrouted {method} {path}")

    def posts(self):
        return [p for m, p in self.calls if m == "POST"]


UP = [run(RISK, "success", rid=9)]
DOWN = [run(RISK, "startup_failure", rid=8, at="2026-12-03T11:00:00Z"),
        run(RISK, "success", rid=7, at="2026-12-02T22:00:00Z")]


class RestartGatesTest(unittest.TestCase):
    def main(self, api, *argv):
        out = io.StringIO()
        return rg.main(["--repo", REPO, *argv], api=api, out=out), out.getvalue()

    def test_gates_down_refuses_apply_and_writes_nothing(self):
        api = FakeApi(DOWN, [pr(1)], {})
        code, text = self.main(api, "--apply")
        self.assertEqual(code, 3)
        self.assertIn("DOWN", text)
        self.assertEqual(api.posts(), [])

    def test_in_progress_probe_counts_as_up(self):
        probe = [run(RISK, None, status="in_progress", at="2026-12-03T12:00:00Z")] + DOWN
        self.assertTrue(rg.gates_up(REPO, FakeApi(probe, [], {}))[0])

    def test_dry_run_lists_stuck_and_skips_draft_fork_and_green(self):
        prs = [pr(1), pr(2, draft=True), pr(3, head_repo="stranger/r"), pr(4), pr(5, head_repo=None)]
        runs = {
            "sha1": [run(RISK, "startup_failure"), run(SEC, "startup_failure")],
            "sha4": [run(RISK, "success"), run(SEC, "success")],
        }
        api = FakeApi(UP, prs, runs)
        code, text = self.main(api)
        self.assertEqual(code, 1)
        self.assertIn("#1 (Risk review, Security gate)", text)
        for n in ("#2", "#3", "#4", "#5"):
            self.assertNotIn(n + " ", text)
        self.assertEqual(api.posts(), [])

    def test_newest_run_per_gate_wins(self):
        runs = {"sha1": [run(RISK, "startup_failure", at="2026-12-03T01:00:00Z"),
                         run(RISK, "success", at="2026-12-03T13:00:00Z"),
                         run(SEC, "success", at="2026-12-03T13:00:00Z")]}
        self.assertEqual(rg.stuck(rg.gate_state(REPO, "sha1", FakeApi(UP, [], runs))), [])

    def test_missing_gate_run_is_stuck(self):
        runs = {"sha1": [run(RISK, "success")]}
        self.assertEqual(rg.stuck(rg.gate_state(REPO, "sha1", FakeApi(UP, [], runs))), ["Security gate"])

    def test_apply_toggles_draft_then_ready_and_respects_max(self):
        fail = [run(RISK, "startup_failure"), run(SEC, "startup_failure")]
        api = FakeApi(UP, [pr(1), pr(2)], {"sha1": fail, "sha2": fail})
        code, text = self.main(api, "--apply", "--max", "1")
        self.assertEqual(code, 1)
        self.assertEqual(api.posts(), [f"repos/{REPO}/pulls/1/ccr/convert_to_draft",
                                       f"repos/{REPO}/pulls/1/ccr/ready_for_review"])
        self.assertIn("#1 (Risk review, Security gate) pr 1  -> restarted", text)

    def test_nothing_stuck_exits_zero(self):
        api = FakeApi(UP, [pr(1)], {"sha1": [run(RISK, "success"), run(SEC, "failure")]})
        self.assertEqual(self.main(api, "--apply")[0], 0)

    def test_api_error_exits_two(self):
        def boom(path, method="GET", fields=None):
            raise ApiError("nope")
        self.assertEqual(self.main(boom)[0], 2)


if __name__ == "__main__":
    unittest.main()
