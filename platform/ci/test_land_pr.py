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
                wait=0, method="squash", no_regen=True)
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

    def test_rate_limit_error_says_when_it_resets(self):
        calls = []

        def runner(cmd, input, capture_output, text):
            calls.append(cmd)
            if cmd[2] == "rate_limit":
                return SimpleNamespace(returncode=0, stdout='{"remaining": 0, "reset": 1764590400}', stderr="")
            return SimpleNamespace(returncode=1, stdout="", stderr="HTTP 403: API rate limit exceeded for installation")

        with unittest.mock.patch.object(lp.time, "time", return_value=1764590400 - 600):
            with self.assertRaises(lp.ApiError) as cm:
                lp.gh("repos/o/r/pulls", runner=runner)
        msg = str(cm.exception)
        self.assertIn("resets at 12:00 UTC (in 11 min)", msg)
        self.assertIn("wait_for.py --timeout 660 --until", msg)
        self.assertEqual(calls[1][:3], ["gh", "api", "rate_limit"])

    def test_a_superseded_cancelled_run_does_not_count(self):
        # #21055: readying the draft reran risk-review; the old suite's run ended cancelled
        runs = [{"id": 1, "name": "risk-review", "status": "completed", "conclusion": "cancelled"},
                {"id": 2, "name": "risk-review", "status": "queued", "conclusion": None},
                {"id": 3, "name": "lint", "status": "completed", "conclusion": "success"}]
        self.assertEqual(lp.summarize_checks(runs)[0], "pending")
        runs[1].update(status="completed", conclusion="success")
        self.assertEqual(lp.summarize_checks(runs)[0], "green")
        runs.append({"id": 4, "name": "lint", "status": "completed", "conclusion": "failure"})
        self.assertEqual(lp.summarize_checks(runs)[0], "red")

    def test_a_burst_limit_with_budget_left_is_not_called_spent(self):
        runner = lambda *a, **k: SimpleNamespace(returncode=0, stdout='{"remaining": 15000, "reset": 1764590400}', stderr="")
        hint = lp.rate_limit_hint(runner)
        self.assertIn("does not describe the limit hit", hint)
        self.assertNotIn("is spent", hint)

    def test_rate_limit_hint_survives_unreadable_rate_limit(self):
        runner = lambda *a, **k: SimpleNamespace(returncode=1, stdout="", stderr="boom")
        self.assertIn("rerun this command after the reset", lp.rate_limit_hint(runner))

    def test_other_errors_do_not_query_rate_limit(self):
        calls = []

        def runner(cmd, **k):
            calls.append(cmd)
            return SimpleNamespace(returncode=1, stdout="", stderr="HTTP 405")

        with self.assertRaises(lp.ApiError):
            lp.gh("x", runner=runner)
        self.assertEqual(len(calls), 1)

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
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): {"check_runs": []},
                       ("POST", "repos/o/r/pulls/7/ccr/ready_for_review"): {},
                       ("PUT", "repos/o/r/pulls/7/merge"): {"sha": "fff"}})
        with redirect_stdout(io.StringIO()):
            self.assertEqual(lp.cmd_merge(args(), api), 0)
        put = [f for m, _, f in api.calls if m == "PUT"][0]
        self.assertEqual(put, {"merge_method": "squash", "sha": "abc123def"})

    def test_merge_skips_ready_when_not_draft(self):
        api = FakeApi({("GET", "repos/o/r/pulls/5"): pr(5, draft=False),
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): {"check_runs": []},
                       ("PUT", "repos/o/r/pulls/5/merge"): {"sha": "fff"}})
        with redirect_stdout(io.StringIO()):
            lp.cmd_merge(args(number=5), api)
        self.assertNotIn("POST", [m for m, _, _ in api.calls])

    def merge_with(self, runs, **kw):
        api = FakeApi({("GET", "repos/o/r/pulls/5"): pr(5, draft=False),
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): {"check_runs": runs},
                       ("PUT", "repos/o/r/pulls/5/merge"): {"sha": "fff"}})
        err = io.StringIO()
        with redirect_stdout(io.StringIO()), redirect_stderr(err):
            code = lp.cmd_merge(args(number=5, **kw), api)
        return code, [m for m, _, _ in api.calls], err.getvalue()

    def test_merge_refuses_a_red_check_that_is_not_required(self):
        venture = "seller-books (lint, types, tests, build, migrations)"
        code, methods, err = self.merge_with([
            {"id": 1, "name": venture, "status": "completed", "conclusion": "failure"},
            {"id": 2, "name": "risk-review", "status": "completed", "conclusion": "success"}])
        self.assertEqual(code, 1)
        self.assertNotIn("PUT", methods)
        self.assertIn(venture, err)

    def test_merge_counts_only_the_newest_run_and_not_cancelled(self):
        code, methods, _ = self.merge_with([
            {"id": 1, "name": "tests", "status": "completed", "conclusion": "failure"},
            {"id": 9, "name": "tests", "status": "completed", "conclusion": "success"},
            {"id": 3, "name": "adversarial-gate", "status": "completed", "conclusion": "cancelled"}])
        self.assertEqual(code, 0)
        self.assertIn("PUT", methods)

    def test_allow_red_merges_past_the_named_check_only(self):
        runs = [{"id": 1, "name": "flaky", "status": "completed", "conclusion": "failure"},
                {"id": 2, "name": "lint", "status": "completed", "conclusion": "timed_out"}]
        self.assertEqual(self.merge_with(runs, allow_red=["flaky"])[0], 1)
        self.assertEqual(self.merge_with(runs, allow_red=["flaky", "lint"])[0], 0)

    def test_parser_takes_repeated_allow_red(self):
        with unittest.mock.patch.object(lp, "cmd_merge", return_value=0) as m, \
                unittest.mock.patch.object(lp, "repo_from_url", return_value="o/r"):
            lp.main(["merge", "5", "--allow-red", "a", "--allow-red", "b"])
            self.assertEqual(m.call_args[0][0].allow_red, ["a", "b"])

    def test_no_pr_for_branch_is_an_error(self):
        api = FakeApi({("GET", "repos/o/r/pulls?head="): []})
        with self.assertRaisesRegex(lp.ApiError, "no open PR"):
            lp.resolve("o/r", None, api)


class AutoMergeTest(unittest.TestCase):
    GREEN = {"id": 2, "name": "risk-review", "status": "completed", "conclusion": "success"}

    def auto_with(self, runs, draft=False, **kw):
        api = FakeApi({("GET", "repos/o/r/pulls/5"): pr(5, draft=draft),
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): {"check_runs": runs},
                       ("POST", "repos/o/r/pulls/5/ccr/ready_for_review"): {},
                       ("PUT", "repos/o/r/pulls/5/ccr/auto_merge"): {}})
        err = io.StringIO()
        with redirect_stdout(io.StringIO()), redirect_stderr(err):
            code = lp.cmd_auto(args(number=5, **kw), api)
        return code, [(m, p) for m, p, _ in api.calls], err.getvalue()

    def test_refuses_to_arm_past_a_red_check_auto_merge_would_ignore(self):
        # PR #21477: auto-merge landed it with `test` red, and main's `test` stayed red.
        code, calls, err = self.auto_with([
            {"id": 1, "name": "test", "status": "completed", "conclusion": "failure"}, self.GREEN])
        self.assertEqual(code, 1)
        self.assertNotIn("PUT", [m for m, _ in calls])
        self.assertIn("red: test", err)

    def test_refuses_while_a_check_is_still_running_or_none_started(self):
        code, calls, err = self.auto_with([
            {"id": 1, "name": "changed-ventures", "status": "in_progress"}, self.GREEN])
        self.assertEqual(code, 1)
        self.assertIn("still running: changed-ventures", err)
        self.assertEqual(self.auto_with([])[0], 1)

    def test_arms_a_green_head_after_readying_it(self):
        code, calls, _ = self.auto_with([
            {"id": 1, "name": "test", "status": "completed", "conclusion": "failure"},
            {"id": 3, "name": "test", "status": "completed", "conclusion": "success"}, self.GREEN],
            draft=True)
        self.assertEqual(code, 0)
        self.assertEqual(calls[-2:], [("POST", "repos/o/r/pulls/5/ccr/ready_for_review"),
                                      ("PUT", "repos/o/r/pulls/5/ccr/auto_merge")])

    def armed_with(self, disarm):
        armed = dict(pr(8, draft=False, sha="bad"), auto_merge={"merge_method": "squash"}, title="t8")
        fine = dict(pr(9, draft=False, sha="good"), auto_merge={"merge_method": "squash"})
        api = FakeApi({("GET", "repos/o/r/pulls?state=open"): [armed, fine, pr(10, sha="x")],
                       ("GET", "repos/o/r/commits/bad/check-runs"): {"check_runs": [
                           {"id": 1, "name": "test", "status": "completed", "conclusion": "failure"}]},
                       ("GET", "repos/o/r/commits/good/check-runs"): {"check_runs": [self.GREEN]},
                       ("DELETE", "repos/o/r/pulls/8/ccr/auto_merge"): {}})
        out = io.StringIO()
        with redirect_stdout(out):
            code = lp.cmd_armed(args(disarm=disarm), api)
        return code, [(m, p) for m, p, _ in api.calls], out.getvalue()

    def test_armed_lists_only_red_armed_prs_and_disarms_on_request(self):
        code, calls, out = self.armed_with(False)
        self.assertEqual(code, 1)
        self.assertIn("2 open PR(s) armed for auto-merge; 1 with a red check", out)
        self.assertIn("#8 bad red: test", out)
        self.assertNotIn("DELETE", [m for m, _ in calls])
        self.assertNotIn(("GET", "repos/o/r/commits/x/check-runs?per_page=100&page=1"), calls)
        code, calls, out = self.armed_with(True)
        self.assertEqual(code, 0)
        self.assertIn(("DELETE", "repos/o/r/pulls/8/ccr/auto_merge"), calls)
        self.assertIn("disarmed", out)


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

    def gate_api(self, runs, wf_runs):
        rules = [{"type": "pull_request"},
                 {"type": "required_status_checks", "parameters": {"required_status_checks": [
                     {"context": "a"}, {"context": "risk-review"}]}}]
        return FakeApi({("GET", "repos/o/r/pulls/7"): pr(draft=False),
                        ("GET", "repos/o/r/commits/abc123def/check-runs"): {"check_runs": runs},
                        ("GET", "repos/o/r/rules/branches/main"): rules,
                        ("GET", "repos/o/r/actions/runs?head_sha=abc123def"): {"workflow_runs": wf_runs}})

    def test_required_gate_that_failed_at_startup_exits_4(self):
        api = self.gate_api([{"name": "a", "status": "completed", "conclusion": "success"}],
                            [{"name": "Risk review", "conclusion": "startup_failure"}])
        with redirect_stdout(io.StringIO()) as out:
            code = lp.cmd_checks(args(number=7), api, sleep=lambda s: None, clock=lambda: 0.0)
        self.assertEqual(code, 4)
        self.assertIn("GATE DOWN: required check(s) risk-review", out.getvalue())
        self.assertIn("Risk review ended startup_failure", out.getvalue())

    def test_required_gate_not_started_yet_is_pending(self):
        api = self.gate_api([{"name": "a", "status": "completed", "conclusion": "success"}], [])
        with redirect_stdout(io.StringIO()) as out:
            code = lp.cmd_checks(args(number=7), api, sleep=lambda s: None, clock=lambda: 0.0)
        self.assertEqual(code, 3)
        self.assertIn("not yet started: risk-review", out.getvalue())

    def test_all_required_present_is_green_without_asking_for_workflow_runs(self):
        api = self.gate_api([{"name": "a", "status": "completed", "conclusion": "success"},
                             {"name": "risk-review", "status": "completed", "conclusion": "success"}],
                            [])
        with redirect_stdout(io.StringIO()):
            code = lp.cmd_checks(args(number=7), api, sleep=lambda s: None, clock=lambda: 0.0)
        self.assertEqual(code, 0)
        self.assertFalse(any("actions/runs" in p for _, p, _ in api.calls))

    def test_pending_after_wait_exits_3(self):
        code, _ = self.run_checks([{"name": "b", "status": "queued"}], wait=120)
        self.assertEqual(code, 3)

    def test_wait_backs_off_to_three_minutes(self):
        api = FakeApi({("GET", "repos/o/r/pulls/7"): pr(draft=False),
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): {"check_runs": [
                           {"name": "b", "status": "queued"}]}})
        t, slept = [0.0], []

        def sleep(s):
            slept.append(s)
            t[0] += s

        with redirect_stdout(io.StringIO()):
            code = lp.cmd_checks(args(number=7, wait=1800), api, sleep=sleep, clock=lambda: t[0])
        self.assertEqual(code, 3)
        self.assertEqual(slept[:4], [60, 90, 135, 180])
        self.assertEqual(max(slept), 180)
        polls = sum(1 for _, p, _ in api.calls if "check-runs" in p)
        self.assertLessEqual(polls, 13)  # a flat 60 s poll took 31 in the same 30 min

    def test_rate_limit_mid_wait_pauses_and_polls_again(self):
        calls = {"n": 0}

        def runs(_):
            calls["n"] += 1
            if calls["n"] == 1:
                raise lp.ApiError("gh api GET x: API rate limit exceeded for user ID 1")
            return {"check_runs": [{"name": "a", "status": "completed", "conclusion": "success"}]}

        api = FakeApi({("GET", "repos/o/r/pulls/7"): pr(draft=False),
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): runs})
        t, slept = [0.0], []

        def sleep(s):
            slept.append(s)
            t[0] += s

        with redirect_stdout(io.StringIO()), redirect_stderr(io.StringIO()) as err:
            code = lp.cmd_checks(args(number=7, wait=1800), api, sleep=sleep, clock=lambda: t[0])
        self.assertEqual(code, 0)
        self.assertEqual(slept, [lp.RATE_PAUSE])
        self.assertIn("rate limited while waiting", err.getvalue())

    def test_rate_limit_without_wait_still_raises(self):
        def runs(_):
            raise lp.ApiError("gh api GET x: API rate limit exceeded")

        api = FakeApi({("GET", "repos/o/r/pulls/7"): pr(draft=False),
                       ("GET", "repos/o/r/commits/abc123def/check-runs"): runs})
        with self.assertRaises(lp.ApiError):
            lp.cmd_checks(args(number=7), api, sleep=lambda s: None, clock=lambda: 0.0)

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



class RegenTest(unittest.TestCase):
    def fake_git(self, diff, status):
        return lambda *a: {"diff": diff, "status": status}[a[0]]

    def test_no_venture_yaml_change_does_nothing(self):
        run = unittest.mock.Mock()
        self.assertEqual(lp.regen_indexes(run, self.fake_git("platform/x.py\nventures/a/x.py", "")), [])
        run.assert_not_called()

    def test_stale_indexes_are_committed_and_pushed(self):
        run = unittest.mock.Mock(return_value=SimpleNamespace(returncode=0, stdout="", stderr=""))
        git = self.fake_git("ventures/a/VENTURE.yaml", " M portfolio/monetization/verticals.json")
        with redirect_stdout(io.StringIO()):
            self.assertEqual(lp.regen_indexes(run, git), ["portfolio/monetization/verticals.json"])
        cmds = [c.args[0] for c in run.call_args_list]
        self.assertTrue(cmds[0][1].endswith("transition.py") and cmds[1][1].endswith("verticals.py"))
        self.assertEqual(cmds[2][:2], ["git", "add"])
        self.assertEqual(cmds[3][:2], ["git", "commit"])
        self.assertEqual(cmds[4][:2], ["git", "push"])
        self.assertEqual(cmds[3][-1], "portfolio/monetization/verticals.json")

    def test_stripped_status_keeps_the_whole_path(self):
        # The real git() strips output, so the first porcelain line arrives as "M path".
        run = unittest.mock.Mock(return_value=SimpleNamespace(returncode=0, stdout="", stderr=""))
        git = self.fake_git("ventures/a/VENTURE.yaml", "M portfolio/monetization/transition.json\n M portfolio/monetization/verticals.json")
        with redirect_stdout(io.StringIO()):
            self.assertEqual(lp.regen_indexes(run, git), ["portfolio/monetization/transition.json", "portfolio/monetization/verticals.json"])

    def test_fresh_indexes_commit_nothing(self):
        run = unittest.mock.Mock(return_value=SimpleNamespace(returncode=0, stdout="", stderr=""))
        self.assertEqual(lp.regen_indexes(run, self.fake_git("ventures/a/VENTURE.yaml", "")), [])
        self.assertEqual(len(run.call_args_list), 2)

    def test_failed_script_stops_before_committing(self):
        run = unittest.mock.Mock(return_value=SimpleNamespace(returncode=1, stdout="", stderr="boom"))
        with redirect_stderr(io.StringIO()):
            self.assertEqual(lp.regen_indexes(run, self.fake_git("ventures/a/VENTURE.yaml", "x")), [])
        self.assertEqual(len(run.call_args_list), 1)

    def test_open_runs_regen_unless_told_not_to(self):
        api = FakeApi({("GET", "repos/o/r/pulls?head="): [pr()]})
        regen = unittest.mock.Mock()
        with unittest.mock.patch.object(lp, "git", return_value="feat"), redirect_stdout(io.StringIO()):
            lp.cmd_open(args(no_regen=False), api, regen=regen)
            lp.cmd_open(args(), api, regen=regen)
        self.assertEqual(regen.call_count, 1)


if __name__ == "__main__":
    unittest.main()
