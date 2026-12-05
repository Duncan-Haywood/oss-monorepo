"""Tests for regate_backlog.py, with a fake `gh api` (no network)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import regate_backlog as rb  # noqa: E402

REPO = "Duncan-Haywood/oss-monorepo"


def run(wf, rid, conclusion="startup_failure", status="completed", sha="s1"):
    return {"id": rid, "path": f".github/workflows/{wf}", "name": wf.split(".")[0],
            "status": status, "conclusion": conclusion, "head_sha": sha,
            "created_at": "2026-12-05T00:00:00Z"}


def pr(n, sha, draft=False, fork=False):
    return {"number": n, "draft": draft, "title": f"PR {n}", "created_at": "2026-12-03T00:00:00Z",
            "head": {"sha": sha, "repo": {"full_name": "someone/fork" if fork else REPO}}}


class FakeApi:
    def __init__(self, gate_down=True, prs=(), runs_by_sha=None, refuse=None):
        self.gate_down = gate_down
        self.prs = list(prs)
        self.runs_by_sha = runs_by_sha or {}
        self.refuse = refuse or {}
        self.puts = []

    def __call__(self, path, method="GET", fields=None):
        if method == "PUT":
            n = int(path.split("/pulls/")[1].split("/")[0])
            if n in self.refuse:
                raise rb.ApiError(self.refuse[n])
            self.puts.append((path, fields))
            return {}
        if "/actions/workflows/" in path:
            wf = path.split("/actions/workflows/")[1].split("/")[0]
            return {"workflow_runs": [run(wf, 9, "startup_failure" if self.gate_down else "success")]}
        if "/pulls?" in path:
            page = int(path.rsplit("page=", 1)[1])
            return self.prs[(page - 1) * 100:page * 100]
        if "/actions/runs?head_sha=" in path:
            sha = path.split("head_sha=")[1].split("&")[0]
            return {"workflow_runs": self.runs_by_sha.get(sha, [])}
        raise AssertionError(path)


def test_gate_state_newest_completed_decides():
    assert rb.gate_state([run("a.yml", 2), run("a.yml", 1, "success")]) == "down"
    assert rb.gate_state([run("a.yml", 2, "failure"), run("a.yml", 1)]) == "up"
    assert rb.gate_state([run("a.yml", 3, None, "queued")]) == "up"
    assert rb.gate_state([]) == "unknown"


def test_stranded_runs_takes_newest_run_per_gate():
    api = FakeApi(runs_by_sha={"s1": [
        run("priv-risk-review.yml", 1),                      # old failure, superseded
        run("priv-risk-review.yml", 5, "success"),
        run("priv-security-gate.yml", 4),                    # still stranded
        run("priv-branch-cleanup.yml", 6),                   # not a gate
    ]})
    got = rb.stranded_runs(REPO, "s1", api=api)
    assert [r["id"] for r in got] == [4]


def test_candidates_skip_forks_drafts_and_healthy():
    prs = [pr(1, "a"), pr(2, "b", fork=True), pr(3, "c", draft=True), pr(4, "d")]
    runs = {sha: [run("priv-risk-review.yml", i)] for i, sha in enumerate("abcd")}
    runs["d"] = [run("priv-risk-review.yml", 7, "success")]
    api = FakeApi(prs=prs, runs_by_sha=runs)
    assert [p["number"] for p, _ in rb.candidates(REPO, api=api)] == [1]
    assert [p["number"] for p, _ in rb.candidates(REPO, include_drafts=True, api=api)] == [1, 3]


def test_candidates_limit_keeps_oldest_first():
    prs = [pr(n, f"s{n}") for n in range(1, 40)]
    runs = {f"s{n}": [run("priv-security-gate.yml", n)] for n in range(1, 40)}
    api = FakeApi(prs=prs, runs_by_sha=runs)
    assert [p["number"] for p, _ in rb.candidates(REPO, limit=3, api=api)] == [1, 2, 3]


def test_open_prs_pages_past_100():
    api = FakeApi(prs=[pr(n, f"s{n}") for n in range(150)])
    assert len(rb.open_prs(REPO, api=api)) == 150


def test_refire_refuses_while_gate_down():
    api = FakeApi(gate_down=True, prs=[pr(1, "a")], runs_by_sha={"a": [run("priv-risk-review.yml", 1)]})
    assert rb.main(["refire", "--apply"], api=api) == 3
    assert api.puts == []


def test_refire_dry_run_then_apply_updates_branch_once_per_pr():
    api = FakeApi(gate_down=False, prs=[pr(1, "a"), pr(2, "b")], runs_by_sha={
        "a": [run("priv-risk-review.yml", 11), run("priv-security-gate.yml", 12)],
        "b": [run("priv-security-gate.yml", 21)]})
    assert rb.main(["refire"], api=api) == 0
    assert api.puts == []
    assert rb.main(["refire", "--apply", "--max", "1"], api=api) == 0
    assert api.puts == [(f"repos/{REPO}/pulls/1/update-branch", {"expected_head_sha": "a"})]


def test_refire_skips_not_behind_and_conflicts(capsys):
    api = FakeApi(gate_down=False, prs=[pr(1, "a"), pr(2, "b"), pr(3, "c")], runs_by_sha={
        s: [run("priv-security-gate.yml", i)] for i, s in enumerate("abc")},
        refuse={1: "gh api PUT x: There are no new commits on the base branch. (HTTP 422)",
                2: "gh api PUT x: merge conflict between base and head (HTTP 422)"})
    assert rb.main(["refire", "--apply"], api=api) == 0
    out = capsys.readouterr().out
    assert "skip #1: not behind main" in out and "skip #2:" in out
    assert "3 PR(s), 1 updated, 1 not behind main, 1 refused" in out


def test_force_refires_while_down():
    api = FakeApi(gate_down=True, prs=[pr(1, "a")], runs_by_sha={"a": [run("priv-risk-review.yml", 3)]})
    assert rb.main(["refire", "--apply", "--force", "--max", "1"], api=api) == 0
    assert len(api.puts) == 1


def test_status_exit_codes():
    assert rb.main(["status"], api=FakeApi(gate_down=True)) == 1
    assert rb.main(["status"], api=FakeApi(gate_down=False)) == 0
