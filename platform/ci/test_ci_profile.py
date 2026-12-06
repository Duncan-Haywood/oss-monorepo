#!/usr/bin/env python3
"""Tests for ci_profile.py.

The tool's job is to say how much of a job is overhead, so most of these pin
the step classification and the jobs it must leave out (never ran, skipped),
because a starved job counted as zero-second work would dilute every share.
"""

import io
import json
import os
import tempfile
import unittest
import unittest.mock

import ci_profile as cp


def step(name, start, end):
    return {"name": name, "started_at": f"2026-10-21T01:{start}Z",
            "completed_at": f"2026-10-21T01:{end}Z"}


def job(workflow="Research", name="homepage", runner_id=7, conclusion="success", steps=None,
        created="00:00", started="00:10", completed="02:00"):
    return {
        "workflow_name": workflow,
        "name": name,
        "runner_id": runner_id,
        "conclusion": conclusion,
        "created_at": f"2026-10-21T01:{created}Z",
        "started_at": f"2026-10-21T01:{started}Z",
        "completed_at": f"2026-10-21T01:{completed}Z",
        "steps": steps if steps is not None else [
            step("Set up job", "00:10", "00:11"),
            step("Run actions/checkout@v4", "00:11", "01:51"),
            step("Run actions/setup-python@v5", "01:51", "01:52"),
            step("Run python3 research/_homepage/build.py", "01:52", "01:59"),
            step("Post Run actions/setup-python@v5", "01:59", "01:59"),
            step("Complete job", "01:59", "02:00"),
        ],
    }


class StepKind(unittest.TestCase):
    def test_checkout_and_setup_are_overhead(self):
        self.assertEqual(cp.step_kind("Run actions/checkout@v4"), cp.CHECKOUT)
        self.assertEqual(cp.step_kind("Run actions/setup-node@v4"), cp.SETUP)
        self.assertEqual(cp.step_kind("Set up job"), cp.SETUP)
        self.assertEqual(cp.step_kind("Post Run actions/setup-node@v4"), cp.SETUP)

    def test_a_named_step_is_work(self):
        self.assertEqual(cp.step_kind("node --test in each touched venture"), cp.WORK)
        # A step that only mentions setup in prose is still the job's work.
        self.assertEqual(cp.step_kind("Test the setup wizard"), cp.WORK)
        self.assertEqual(cp.step_kind("Upload Post results"), cp.WORK)


class JobProfile(unittest.TestCase):
    def test_splits_time_by_kind(self):
        p = cp.job_profile(job())
        self.assertEqual(p["seconds"], 110)
        self.assertEqual(p["queue"], 10)
        self.assertEqual(p["kinds"][cp.CHECKOUT], 100)
        self.assertEqual(p["kinds"][cp.WORK], 7)
        self.assertEqual(p["kinds"][cp.SETUP], 3)

    def test_a_job_that_never_got_a_runner_is_left_out(self):
        self.assertIsNone(cp.job_profile(job(runner_id=0)))
        self.assertIsNone(cp.job_profile(job(runner_id=None)))

    def test_a_skipped_job_is_left_out(self):
        self.assertIsNone(cp.job_profile(job(conclusion="skipped")))

    def test_inverted_timestamps_count_as_zero_not_negative(self):
        self.assertEqual(cp.span("2026-10-21T01:00:05Z", "2026-10-21T01:00:01Z"), 0.0)


class Summarise(unittest.TestCase):
    def test_heaviest_workflow_first_with_shares(self):
        rows = cp.summarise([
            job(),
            job(),
            job(workflow="Prompts", name="test", completed="00:30"),
            job(runner_id=0),
        ])
        self.assertEqual([r["workflow"] for r in rows], ["Research", "Prompts"])
        research = rows[0]
        self.assertEqual(research["jobs"], 2)
        self.assertEqual(research["median_job_seconds"], 110)
        self.assertAlmostEqual(research["checkout_share"], 0.91, places=2)
        self.assertEqual(research["heaviest_steps"][0]["name"],
                         "Run python3 research/_homepage/build.py")

    def test_render_flags_an_overhead_dominated_job(self):
        out = cp.render(cp.summarise([job(), job()]), top=5, window="test")
        self.assertIn("Spends half or more", out)
        self.assertIn("Research: median job 110s", out)

    def test_render_does_not_flag_a_job_doing_real_work(self):
        busy = job(steps=[step("Run actions/checkout@v4", "00:10", "00:20"),
                          step("pytest", "00:20", "02:00")])
        out = cp.render(cp.summarise([busy]), top=5, window="test")
        self.assertNotIn("Spends half or more", out)


class Fetch(unittest.TestCase):
    def test_lists_then_reads_each_runs_jobs(self):
        calls = []

        def api(path):
            calls.append(path)
            if "/actions/runs?" in path:
                if "page=1" in path:
                    return {"workflow_runs": [
                        {"id": 2, "created_at": "2026-10-21T01:02:00Z"},
                        {"id": 1, "created_at": "2026-10-21T01:01:00Z"},
                    ]}
                return {"workflow_runs": []}
            return {"jobs": [job()]}

        payload = cp.fetch(api, "o/r", runs=2)
        self.assertEqual(len(payload["jobs"]), 2)
        self.assertIn("(2 runs)", payload["window"])
        self.assertEqual(calls[1:], ["repos/o/r/actions/runs/2/jobs?per_page=100",
                                     "repos/o/r/actions/runs/1/jobs?per_page=100"])


class OwnerTier(unittest.TestCase):
    def test_names_come_from_priv_workflows_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            for name, body in (("priv-gate.yml", "name: Security gate\non: push\n"),
                               ("priv-bare.yml", "on: push\n"),
                               ("pages-ci.yml", "name: Pages\n")):
                with open(os.path.join(tmp, name), "w", encoding="utf-8") as handle:
                    handle.write(body)
            self.assertEqual(cp.owner_tier_names(tmp),
                             {"Security gate", ".github/workflows/priv-bare.yml"})

    def test_render_lists_agent_rows_and_summarises_the_owner_tier(self):
        rows, owner = cp.split_owner_tier(
            cp.summarise([job(workflow="CI policy"), job(workflow="CI policy"), job()]),
            frozenset({"CI policy"}))
        out = cp.render(rows, top=5, window="test", owner_rows=owner)
        table = out.split("\n\n")[1]
        self.assertIn("Research", table)
        self.assertNotIn("CI policy", table)
        self.assertIn("Owner tier, not listed: 1 priv-* workflows", out)
        self.assertIn("67% of the pool", out)
        self.assertIn("3 jobs", out)  # the totals still cover the whole pool


class Cache(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        patcher = unittest.mock.patch.dict(os.environ, {"CI_PROFILE_CACHE": self.tmp.name})
        patcher.start()
        self.addCleanup(patcher.stop)
        self.calls = []

    def api(self, path):
        self.calls.append(path)
        if "/actions/runs?" in path:
            return {"workflow_runs": [{"id": 1, "created_at": "2026-10-21T01:01:00Z"}]
                    if "page=1" in path else []}
        return {"jobs": [job()]}

    def run_main(self, *argv):
        with unittest.mock.patch("sys.stdout", io.StringIO()), \
                unittest.mock.patch("sys.stderr", io.StringIO()) as err:
            self.assertEqual(cp.main(["--runs", "1", *argv], api=self.api), 0)
        return err.getvalue()

    def test_a_second_call_reuses_the_reading(self):
        self.run_main()
        first = len(self.calls)
        err = self.run_main("--steps", "3")
        self.assertEqual(len(self.calls), first)
        self.assertIn("reusing the reading", err)

    def test_fresh_reads_again(self):
        self.run_main()
        first = len(self.calls)
        self.run_main("--fresh")
        self.assertEqual(len(self.calls), 2 * first)

    def test_a_stale_reading_is_not_used(self):
        path = cp.cache_path("o/r", 1)
        cp.write_cache(path, {"window": "w", "jobs": []})
        payload, _ = cp.read_cache(path, now=path.stat().st_mtime + cp.CACHE_TTL + 1)
        self.assertIsNone(payload)
        payload, age = cp.read_cache(path, now=path.stat().st_mtime + 60)
        self.assertEqual(payload["window"], "w")
        self.assertEqual(age, 60)


class Main(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        patcher = unittest.mock.patch.dict(os.environ, {"CI_PROFILE_CACHE": tmp.name})
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_from_json_round_trip(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "runs.json")
            with open(path, "w", encoding="utf-8") as handle:
                json.dump({"window": "w", "jobs": [job()]}, handle)
            out = io.StringIO()
            with unittest.mock.patch("sys.stdout", out):
                self.assertEqual(cp.main(["--from-json", path, "--json"]), 0)
            data = json.loads(out.getvalue())
            self.assertEqual(data["totals"]["jobs"], 1)
            self.assertEqual(data["rows"][0]["workflow"], "Research")

    def test_steps_view_lists_heaviest_step_first(self):
        slow = [step("Run big build", "00:10", "01:10"), step("Run small", "01:10", "01:20")]
        with tempfile.TemporaryDirectory() as tmp:
            path = os.path.join(tmp, "runs.json")
            with open(path, "w", encoding="utf-8") as handle:
                json.dump({"window": "w", "jobs": [job(steps=slow), job(steps=slow)]}, handle)
            out = io.StringIO()
            with unittest.mock.patch("sys.stdout", out):
                self.assertEqual(cp.main(["--from-json", path, "--steps", "1", "--json"]), 0)
            rows = json.loads(out.getvalue())
            self.assertEqual(len(rows), 1)
            self.assertEqual(rows[0]["step"], "Run big build")
            self.assertEqual(rows[0]["runs"], 2)
            self.assertEqual(rows[0]["minutes"], 2.0)

    def test_api_failure_exits_2(self):
        def api(path):
            raise RuntimeError("GET failed: HTTP 403")

        err = io.StringIO()
        with unittest.mock.patch("sys.stderr", err):
            self.assertEqual(cp.main(["--runs", "1"], api=api), 2)
        self.assertIn("HTTP 403", err.getvalue())


def test_http_api_retries_truncated_body():
    import http.client
    import io
    import ci_profile

    calls = []

    class Resp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    class Bad(Resp):
        def read(self, *a):
            raise http.client.IncompleteRead(b"", 5)

    def opener(req, timeout=0):
        calls.append(1)
        return Bad() if len(calls) < 3 else Resp(b'{"ok": 1}')

    assert ci_profile.http_api(opener=opener)("x") == {"ok": 1}
    assert len(calls) == 3


def _http_error(code):
    import urllib.error
    return urllib.error.HTTPError("u", code, "x", {}, None)


def _ok_response(body):
    import io

    class Resp(io.BytesIO):
        def __enter__(self):
            return self

        def __exit__(self, *a):
            return False

    return Resp(body)


def test_http_api_retries_a_502_then_succeeds():
    import ci_profile

    calls, waits = [], []

    def opener(req, timeout=0):
        calls.append(1)
        if len(calls) < 3:
            raise _http_error(502)
        return _ok_response(b'{"ok": 1}')

    assert ci_profile.http_api(opener=opener, sleep=waits.append)("x") == {"ok": 1}
    assert len(calls) == 3
    assert waits == [1, 2]


def test_http_api_does_not_retry_a_4xx():
    import ci_profile
    import pytest

    calls = []

    def opener(req, timeout=0):
        calls.append(1)
        raise _http_error(404)

    with pytest.raises(RuntimeError, match="HTTP 404"):
        ci_profile.http_api(opener=opener, sleep=lambda s: None)("x")
    assert len(calls) == 1


def test_http_api_gives_up_after_three_502s():
    import ci_profile
    import pytest

    calls = []

    def opener(req, timeout=0):
        calls.append(1)
        raise _http_error(502)

    with pytest.raises(RuntimeError, match="HTTP 502"):
        ci_profile.http_api(opener=opener, sleep=lambda s: None)("x")
    assert len(calls) == 3


def _runs(n):
    return [{"id": i, "created_at": f"2026-12-0{1 + i % 5}T00:00:00Z"} for i in range(n)]


def test_fetch_leaves_out_a_run_whose_jobs_cannot_be_read():
    import ci_profile

    def api(path):
        if "actions/runs?" in path:
            return {"workflow_runs": _runs(4) if "page=1" in path else []}
        if "/runs/2/" in path:
            raise RuntimeError("GET x failed: HTTP 502")
        return {"jobs": [{"name": path}]}

    payload = ci_profile.fetch(api, "o/r", 4)
    assert len(payload["jobs"]) == 3
    assert payload["skipped_runs"] == 1
    assert "1 left out" in payload["window"]


def test_fetch_fails_when_most_runs_cannot_be_read():
    import ci_profile
    import pytest

    def api(path):
        if "actions/runs?" in path:
            return {"workflow_runs": _runs(3) if "page=1" in path else []}
        if "/runs/0/" in path:
            return {"jobs": []}
        raise RuntimeError("GET x failed: HTTP 502")

    with pytest.raises(RuntimeError, match="2 of 3 runs"):
        ci_profile.fetch(api, "o/r", 3)


if __name__ == "__main__":
    unittest.main()
