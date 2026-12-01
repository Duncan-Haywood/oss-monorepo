"""Tests for land_pr.py with a fake `gh api` (no network)."""
import argparse
import io
import json
import unittest
import unittest.mock
from contextlib import redirect_stderr, redirect_stdout
from types import SimpleNamespace

import land_pr as lp


def pr(n=7, draft=True, sha="abc123def"):
    return {"number": n, "draft": draft, "html_url": f"https://x/pull/{n}", "head": {"sha": sha}}


class FakeApi:
    def __init__(self, routes):
        self.routes, self.calls = routes, []

    def __call__(self, path, method="GET", fields=None):
        self.calls.append((method, path, fields))
        for (m, prefix), value in self.routes.items():
            if m == method and path.startswith(prefix):
                return value(fields) if callable(value) else value
        raise lp.ApiError(f"unrouted {method} {path}")


def args(**kw):
    base = dict(repo="o/r", number=None, title="t", body_file=None, base="main", ready=False,
                wait=0, method="squash", skip_index_check=False)
    base.update(kw)
    return argparse.Namespace(**base)


class GhTest(unittest.TestCase):
    def test_sends_fields_as_json_stdin_and_parses_output(self):
        seen = {}

        def runner(cmd, input, capture_output, text):
            seen["cmd"], seen["input"] = cmd, input
            return SimpleNamespace(returncode=0, stdout='{"number": 3}', stderr="")

        self.assertEqual(lp.gh("repos/o/r/pulls", "POST", {"a": 1}, runner=runner), {"number": 3})
        self.assertEqual(seen["cmd"], ["gh", "api", "-X", "POST", "repos/o/r/pulls", "--input", "-"])
        self.assertEqual(json.loads(seen["input"]), {"a": 1})

    def test_error_raises(self):
        runner = lambda *a, **k: SimpleNamespace(returncode=1, stdout="", stderr="HTTP 405")
        with self.assertRaisesRegex(lp.ApiError, "405"):
            lp.gh("x", runner=runner)

    def test_repo_from_url(self):
        self.assertEqual(lp.repo_from_url("https://github.com/A/b.git"), "A/b")
        self.assertEqual(lp.repo_from_url("git@github.com:A/b"), "A/b")
        self.assertIsNone(lp.repo_from_url("http://127.0.0.1:1234/git/x"))


class CommandTest(unittest.TestCase):
    def setUp(self):
        p = unittest.mock.patch.object(lp, "git", return_value="feat")
        p.start()
        self.addCleanup(p.stop)

    def test_open_reuses_existing_pr(self):
        api = FakeApi({("GET", "repos/o/r/pulls?head=o:feat"): [pr()]})
        with redirect_stdout(io.StringIO()) as out:
            self.assertEqual(lp.cmd_open(args(), api), 0)
        self.assertIn("exists: #7", out.getvalue())
        self.assertFalse(any(m == "POST" for m, _, _ in api.calls))

    def test_open_creates_draft(self):
        api = FakeApi({("GET", "repos/o/r/pulls?head="): [], ("POST", "repos/o/r/pulls"): pr(9)})
        with redirect_stdout(io.StringIO()):
            lp.cmd_open(args(), api)
        post = [f for m, _, f in api.calls if m == "POST"][0]
        self.assertEqual((post["head"], post["draft"], post["base"]), ("feat", True, "main"))

    def test_open_stops_when_it_regenerated_an_index(self):
        api = FakeApi({("GET", "repos/o/r/pulls?head="): [], ("POST", "repos/o/r/pulls"): pr(9)})
        a = args(repo=lp.DEFAULT_REPO)
        with redirect_stderr(io.StringIO()) as err:
            code = lp.cmd_open(a, api, indexes=lambda: ["portfolio/monetization/verticals.json"])
        self.assertEqual(code, 2)
        self.assertIn("verticals.json", err.getvalue())
        self.assertEqual(api.calls, [])

    def test_open_proceeds_when_indexes_current_or_skipped(self):
        for kw, idx in (({}, lambda: []), ({"skip_index_check": True}, lambda: self.fail("ran"))):
            api = FakeApi({("GET", "repos/Duncan-Haywood/oss-monorepo/pulls?head="): [],
                           ("POST", "repos/Duncan-Haywood/oss-monorepo/pulls"): pr(9)})
            with redirect_stdout(io.StringIO()):
                self.assertEqual(lp.cmd_open(args(repo=lp.DEFAULT_REPO, **kw), api, indexes=idx), 0)

    def test_open_takes_inline_body(self):
        api = FakeApi({("GET", "repos/o/r/pulls?head="): [], ("POST", "repos/o/r/pulls"): pr(9)})
        with redirect_stdout(io.StringIO()):
            lp.cmd_open(args(body="hello"), api)
        post = [f for m, _, f in api.calls if m == "POST"][0]
        self.assertEqual(post["body"], "hello")

    def test_body_takes_inline_text(self):
        api = FakeApi({("GET", "repos/o/r/pulls?head="): [pr()], ("PATCH", "repos/o/r/pulls/7"): {}})
        with redirect_stdout(io.StringIO()):
            lp.cmd_body(args(body="new", title=None), api)
        patch = [f for m, _, f in api.calls if m == "PATCH"][0]
        self.assertEqual(patch, {"body": "new"})

    def test_parser_accepts_draft_and_body_and_refuses_both_states(self):
        with unittest.mock.patch.object(lp, "cmd_open", return_value=0) as op, \
                unittest.mock.patch.object(lp, "repo_from_url", return_value="o/r"):
            self.assertEqual(lp.main(["open", "--title", "t", "--draft", "--body", "b"]), 0)
            a = op.call_args[0][0]
            self.assertEqual((a.ready, a.body), (False, "b"))
            with redirect_stderr(io.StringIO()), self.assertRaises(SystemExit):
                lp.main(["open", "--title", "t", "--draft", "--ready"])

    def test_merge_readies_draft_then_squashes_pinned_head(self):
        api = FakeApi({("GET", "repos/o/r/pulls?head="): [pr()],
                       ("POST", "repos/o/r/pulls/7/ccr/ready_for_review"): {},
                       ("PUT", "repos/o/r/pulls/7/merge"): {"sha": "fff"}})
        with redirect_stdout(io.StringIO()):
            self.assertEqual(lp.cmd_merge(args(), api), 0)
        put = [f for m, _, f in api.calls if m == "PUT"][0]
        self.assertEqual(put, {"merge_method": "squash", "sha": "abc123def"})

    def test_merge_skips_ready_when_not_draft(self):
        api = FakeApi({("GET", "repos/o/r/pulls/5"): pr(5, draft=False),
                       ("PUT", "repos/o/r/pulls/5/merge"): {"sha": "fff"}})
        with redirect_stdout(io.StringIO()):
            lp.cmd_merge(args(number=5), api)
        self.assertNotIn("POST", [m for m, _, _ in api.calls])

    def test_no_pr_for_branch_is_an_error(self):
        api = FakeApi({("GET", "repos/o/r/pulls?head="): []})
        with self.assertRaisesRegex(lp.ApiError, "no open PR"):
            lp.resolve("o/r", None, api)


class ChecksTest(unittest.TestCase):
    def run_checks(self, runs, wait=0):
        api = FakeApi({("GET", "repos/o/r/pulls/7"): pr(draft=False),
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): {"check_runs": runs}})
        t = [0.0]
        clock = lambda: t[0]

        def sleep(s):
            t[0] += s

        with redirect_stdout(io.StringIO()) as out:
            code = lp.cmd_checks(args(number=7, wait=wait), api, sleep=sleep, clock=clock)
        return code, out.getvalue()

    def test_green(self):
        code, out = self.run_checks([{"name": "a", "status": "completed", "conclusion": "success"},
                                     {"name": "b", "status": "completed", "conclusion": "skipped"}])
        self.assertEqual(code, 0)
        self.assertIn("green: 2", out)

    def test_red_beats_pending(self):
        code, out = self.run_checks([{"name": "a", "status": "completed", "conclusion": "failure"},
                                     {"name": "b", "status": "in_progress"}])
        self.assertEqual(code, 1)
        self.assertIn("RED     a", out)

    def test_no_runs_yet_is_pending_not_green(self):
        code, _ = self.run_checks([])
        self.assertEqual(code, 3)

    def test_pending_after_wait_exits_3(self):
        code, _ = self.run_checks([{"name": "b", "status": "queued"}], wait=120)
        self.assertEqual(code, 3)

    def test_ready_flag_readies_draft_before_polling(self):
        api = FakeApi({("GET", "repos/o/r/pulls/7"): pr(draft=True),
                       ("POST", "repos/o/r/pulls/7/ccr/ready_for_review"): {},
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): {"check_runs": [
                           {"name": "a", "status": "completed", "conclusion": "success"}]}})
        with redirect_stdout(io.StringIO()) as out:
            code = lp.cmd_checks(args(number=7, ready=True), api)
        self.assertEqual(code, 0)
        paths = [p for _, p, _ in api.calls]
        post = paths.index("repos/o/r/pulls/7/ccr/ready_for_review")
        first_poll = next(i for i, p in enumerate(paths) if p.startswith("repos/o/r/commits/abc123def/check-runs"))
        self.assertLess(post, first_poll)
        self.assertIn("ready: #7", out.getvalue())

    def test_checks_without_ready_flag_leaves_draft(self):
        self.run_checks([{"name": "a", "status": "completed", "conclusion": "success"}])
        # run_checks' PR is not a draft; a draft without --ready is not touched either
        api = FakeApi({("GET", "repos/o/r/pulls/7"): pr(draft=True),
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): {"check_runs": []}})
        with redirect_stdout(io.StringIO()):
            lp.cmd_checks(args(number=7), api)
        self.assertNotIn("POST", [m for m, _, _ in api.calls])


if __name__ == "__main__":
    unittest.main()
