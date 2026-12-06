#!/usr/bin/env python3
"""Unit tests for run_venture_tests.py, the venture test step of CI.

Run: python3 -m unittest test_run_venture_tests   (from platform/ci/)
"""
import importlib.util
import subprocess
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import run_venture_tests as rvt

# A named local run starts the real unwired tree checks, which scan the real
# tree (about 40 s). Every test runs without them; TreeChecks and the one
# Selection test that drives them use REAL_START with a fake run_everything.
REAL_START = rvt.start_tree_checks


def setUpModule():
    patcher = mock.patch.object(rvt, "start_tree_checks", lambda: None)
    patcher.start()
    unittest.addModuleCleanup(patcher.stop)


class FakeVentures(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        patcher = mock.patch.object(rvt, "VENTURES", self.root)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.addCleanup(self.tmp.cleanup)
        self.wf = self.root / ".wf"
        self.wf.mkdir()
        wf = mock.patch.object(rvt, "WORKFLOWS", self.wf)
        wf.start()
        self.addCleanup(wf.stop)
        rvt.clear_workflow_caches()
        self.addCleanup(rvt.clear_workflow_caches)
        # The real platform/pages checks scan the real tree; these tests use
        # a fake one (test_page_checks_* opt back in with their own).
        pages = mock.patch.object(rvt, "PAGES", self.root / ".no-pages")
        pages.start()
        self.addCleanup(pages.stop)

    OWN_CI = ("jobs:\n  t:\n    defaults:\n      run:\n        working-directory: ventures/own\n"
              "    steps:\n      - run: pip install pytest\n      - run: python3 -m pytest -q\n")
    PY_PASS = "import unittest\nclass T(unittest.TestCase):\n    def test_x(self): self.assertTrue(True)\n"

    def venture(self, slug, files):
        for name, body in files.items():
            path = self.root / slug / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(body)

    def test_a_passing_suite_runs_from_the_venture_directory(self):
        # The per-venture workflows this replaced ran `node --test` from the
        # venture's own directory, so a relative read must keep working.
        self.venture("a", {
            "data.txt": "hi",
            "x.test.mjs": "import test from 'node:test'; import fs from 'node:fs';"
                          "test('t', () => { if (fs.readFileSync('data.txt', 'utf8') !== 'hi') throw 1; });",
        })
        slug, ok, _, _ = rvt.run("a")
        self.assertEqual((slug, ok), ("a", True))

    def test_ci_fetch_runs_first_and_a_failed_fetch_fails_the_venture(self):
        # ids-model-check's licensed test data was never fetched in CI, so its
        # conformance tests skipped there (red-team record 2026-11-16, #1).
        test = ("import test from 'node:test'; import fs from 'node:fs';"
                "test('t', { skip: !fs.existsSync('data/x') }, () => {});")
        self.venture("f", {"ci-fetch.sh": "mkdir -p data && touch data/x\n", "x.test.mjs": test})
        slug, ok, out, _ = rvt.run("f")
        self.assertTrue(ok, out)
        self.assertIn("$ sh ci-fetch.sh", out)
        self.assertEqual(rvt.skipped(out)[0], 0)
        self.venture("g", {"ci-fetch.sh": "exit 3\n", "x.test.mjs": test})
        self.assertFalse(rvt.run("g")[1])
        # no suites, nothing to fetch for
        self.venture("h", {"ci-fetch.sh": "exit 3\n"})
        self.assertEqual(rvt.fetch_command("h")[0][0], ["sh", "ci-fetch.sh"])
        self.assertFalse(rvt.has_tests("h"))

    def test_a_named_run_prints_each_step_as_it_starts(self):
        # A background run redirected to a file showed nothing until the
        # venture ended (doc friction 2026-11-20T12:38).
        self.venture("p", {"x.test.mjs": "import test from 'node:test'; test('t', () => {});"})
        import contextlib, io
        buf = io.StringIO()
        with mock.patch.object(rvt, "PROGRESS", True), contextlib.redirect_stdout(buf):
            self.assertTrue(rvt.run("p")[1])
        self.assertIn("p: step 1/1 started at 0s: node --test in .", buf.getvalue())
        buf = io.StringIO()
        with mock.patch.object(rvt, "PROGRESS", False), contextlib.redirect_stdout(buf):
            rvt.run("p")
        self.assertEqual(buf.getvalue(), "")

    def test_the_step_count_includes_the_package_manager_steps(self):
        # cmmc printed "step 1/1: node --test in ." and then ran vitest and a
        # typecheck, so the first line read as the whole suite (doc friction 2026-11-30).
        self.venture("q", {"x.test.mjs": "import test from 'node:test'; test('t', () => {});"})
        cwd = self.root / "q"
        steps = [(["bash", "-ec", "true"], cwd, {}, "q.yml", ("q.yml", "vitest")),
                 (["bash", "-ec", "true"], cwd, {}, "q.yml", ("q.yml", "tsc"))]
        import contextlib, io
        buf = io.StringIO()
        with mock.patch.object(rvt, "PROGRESS", True), mock.patch.object(rvt, "ROOT", self.root), \
                mock.patch.object(rvt, "js_run_elsewhere", lambda s: [("q.yml", "vitest")]), \
                mock.patch.object(rvt, "js_commands", lambda s: (steps, [])), \
                contextlib.redirect_stdout(buf):
            self.assertTrue(rvt.run("q", js=True)[1])
        out = buf.getvalue()
        self.assertIn("q: step 1/3 started at 0s: node --test in .", out)
        self.assertIn("q: step 2/3 started at", out)
        self.assertIn("q: step 3/3 started at", out)

    def test_a_failing_suite_fails_the_run(self):
        self.venture("b", {"sub/y.test.mjs": "import test from 'node:test'; test('t', () => { throw new Error('no'); });"})
        self.assertTrue(rvt.has_tests("b"))
        with mock.patch("sys.stdout"):
            self.assertEqual(rvt.main(["b"]), 1)

    def test_a_new_unguarded_object_map_lookup_fails_the_run(self):
        # inherited_keys.py: "constructor" finds Object.prototype in a plain object map
        ok = "import test from 'node:test'; test('t', () => {});"
        self.venture("lk", {"x.test.mjs": ok, "calc.mjs": "const KINDS = { a: 1 };\nexport const k = (o) => KINDS[o.kind] ?? 0;\n"})
        with mock.patch("sys.stdout") as out:
            self.assertEqual(rvt.main(["lk"]), 1)
        printed = "".join(c.args[0] for c in out.write.call_args_list if c.args)
        self.assertIn("ventures/lk/calc.mjs:2: KINDS[o.kind]", printed)
        self.venture("lk", {"calc.mjs": "const KINDS = { a: 1 };\nexport const k = (o) => Object.hasOwn(KINDS, o.kind) ? KINDS[o.kind] : 0;\n"})
        with mock.patch("sys.stdout"):
            self.assertEqual(rvt.main(["lk"]), 0)

    def test_a_hung_suite_is_killed_and_named(self):
        self.venture("c", {"z.test.mjs": "import test from 'node:test'; test('t', () => new Promise(() => setInterval(() => {}, 1000)));"})
        with mock.patch.object(rvt, "SUITE_TIMEOUT", 2):
            _, ok, out, secs = rvt.run("c")
        self.assertFalse(ok)
        self.assertIn("timed out", out)
        self.assertLess(secs, 30)

    def test_a_failing_test_that_leaves_a_server_open_fails_fast(self):
        # About 40 venture server suites close their server as a test's last line,
        # so a failing assertion skips it and the open handle kept `node --test`
        # running until SUITE_TIMEOUT (red-team run 2026-11-12: einvoice-preflight's
        # server.test.mjs hung 300 s on each of four caught mutants).
        self.venture("srv", {"s.test.mjs":
            "import test from 'node:test'; import http from 'node:http';"
            "test('t', async () => { const s = http.createServer(); await new Promise((r) => s.listen(0, r));"
            " throw new Error('assertion that skips the close'); s.close(); });"})
        # FAIL_QUIET is 10 s in CI; 1 s here exercises the same stop and kept
        # this test from being half of the file's 22 s (perf run 2026-11-13).
        with mock.patch.object(rvt, "SUITE_TIMEOUT", 20), \
                mock.patch.object(rvt, "FAIL_QUIET", 1):
            _, ok, out, secs = rvt.run("srv")
        self.assertFalse(ok)
        self.assertNotIn("timed out", out)
        self.assertIn("assertion that skips the close", out)
        self.assertLess(secs, 15)

    def test_node_test_runs_without_force_exit(self):
        # Node 22.23's --test-force-exit in `node --test` runner mode ended files
        # early at random with exit 0: changepoint-detector's engine.test.mjs
        # reported 38 to 94 of 94 tests (docs/history/ci-perf-2026-11-13-
        # changepoint-engine-test-split.md). A green suite must have run them all.
        self.assertNotIn("--test-force-exit", rvt.NODE_TEST)
        self.venture("many", {"m.test.mjs":
            "import test from 'node:test';"
            "for (let i = 0; i < 40; i++) test('t' + i, () => { const e = Date.now() + (i % 10 === 3 ? 400 : 5); while (Date.now() < e); });"})
        _, ok, out, _ = rvt.run("many")
        self.assertTrue(ok, out)
        self.assertIn("# tests 40", out)

    def test_ventures_without_tests_are_skipped(self):
        self.venture("d", {"index.html": "<p>"})
        self.venture("e", {"node_modules/dep/q.test.mjs": "throw 1"})
        self.assertFalse(rvt.has_tests("d"))
        self.assertFalse(rvt.has_tests("e"))
        self.assertFalse(rvt.has_tests("gone"))


    def test_python_tests_run_where_no_workflow_of_its_own_does(self):
        # stranded-branch-finder's 37 unittest cases ran in no CI before.
        self.venture("py", {
            "tool.py": "X = 1\n",
            "test_tool.py": "import unittest, tool\n"
                            "class T(unittest.TestCase):\n"
                            "    def test_x(self): self.assertEqual(tool.X, 1)\n",
        })
        with mock.patch.object(rvt, "workflows_naming", return_value={}):
            self.assertTrue(rvt.has_tests("py"))
            slug, ok, out, _ = rvt.run("py")
        self.assertTrue(ok, out)

    def test_a_failing_python_test_fails_and_both_suites_run(self):
        self.venture("mix", {
            "a.test.mjs": "import test from 'node:test'; test('t', () => {});",
            "tests/test_bad.py": "import unittest\n"
                                 "class T(unittest.TestCase):\n"
                                 "    def test_x(self): self.fail('boom')\n",
        })
        with mock.patch.object(rvt, "workflows_naming", return_value={}):
            _, ok, out, _ = rvt.run("mix")
        self.assertFalse(ok)
        self.assertIn("boom", out)
        self.assertIn("node --test", out)

    def test_python_tests_are_left_to_a_venture_s_own_workflow(self):
        self.venture("own", {"test_x.py": "raise SystemExit(1)\n"})
        (self.wf / "own-ci.yml").write_text(self.OWN_CI)
        self.assertFalse(rvt.has_tests("own"))
        self.assertIn(".github/workflows/own-ci.yml: `python3 -m pytest -q`", rvt.skip_note("own"))

    def test_a_workflow_that_only_names_the_path_does_not_cover_python(self):
        # 2026-11-10: four ventures were named by a workflow (a trigger filter,
        # a node step) that never ran their Python tests.
        self.venture("shared", {"test_a.py": self.PY_PASS})
        (self.wf / "other.yml").write_text(
            "on:\n  push:\n    paths:\n      - 'ventures/shared/**'\n"
            "jobs:\n  t:\n    steps:\n      - working-directory: research/x\n"
            "        run: python3 -m unittest discover\n")
        self.assertTrue(rvt.has_tests("shared"))
        self.assertTrue(rvt.run("shared")[1])
        (self.wf / "other.yml").write_text(
            "jobs:\n  t:\n    steps:\n      - working-directory: ventures/shared\n"
            "        run: python3 -m unittest discover\n")
        rvt.clear_workflow_caches()
        self.assertFalse(rvt.has_tests("shared"))

    PNPM_CI = ("jobs:\n  app:\n    defaults:\n      run:\n        working-directory: ventures/ws/apps/a\n"
               "    steps:\n      - run: pnpm install --frozen-lockfile\n      - run: pnpm typecheck\n"
               "      - run: pnpm test:unit\n      - run: pnpm test:worker\n"
               "      - name: e2e\n        run: |\n          pnpm build\n          pnpm exec playwright test\n"
               "      - run: node --test scripts/x.test.mjs\n"
               "      - run: node --test \"packages/b/src/**/*.test.ts\"\n")

    def test_a_named_pnpm_workspace_is_part_run_and_names_its_workflow(self):
        # 2026-11-27: `run_venture_tests.py payapps` printed "ok, 10 tests" in 0.6 s while its
        # vitest suites (1,956 tests) ran only in payapps-ci.yml; four sessions read it as a pass.
        self.venture("ws", {"x.test.mjs": "import test from 'node:test'; test('t', () => {});"})
        (self.wf / "ws-ci.yml").write_text(self.PNPM_CI)
        self.assertEqual([c for _, c in rvt.js_run_elsewhere("ws")],
                         ["pnpm test:unit", "pnpm test:worker", "pnpm exec playwright test",
                          'node --test "packages/b/src/**/*.test.ts"'])
        with mock.patch.object(rvt, "ON_ACTIONS", False), mock.patch("sys.stdout") as out:
            self.assertEqual(rvt.main(["--no-elsewhere", "ws"]), 0)
        printed = "".join(c.args[0] for c in out.write.call_args_list if c.args)
        self.assertIn("PART ws", printed)
        self.assertIn("NOT run here: 4 step(s) of ws-ci.yml", printed)
        self.assertIn("run_workflow_locally.py ws-ci.yml", printed)
        self.assertIn("1 only partly run", printed)

    def test_ci_mode_and_plain_ventures_keep_ok(self):
        self.venture("ws", {"x.test.mjs": "import test from 'node:test'; test('t', () => {});"})
        (self.wf / "ws-ci.yml").write_text(self.PNPM_CI)
        with mock.patch.object(rvt, "ON_ACTIONS", True), mock.patch("sys.stdout") as out:
            self.assertEqual(rvt.main(["ws"]), 0)
        printed = "".join(c.args[0] for c in out.write.call_args_list if c.args)
        self.assertIn("ok   ws", printed)
        self.assertNotIn("NOT run here", printed)
        # A shared workflow whose pnpm step works in another directory does not count.
        (self.wf / "ws-ci.yml").unlink()
        (self.wf / "other.yml").write_text(
            "on:\n  push:\n    paths: ['ventures/ws/**']\njobs:\n  t:\n    steps:\n"
            "      - working-directory: ventures/elsewhere\n        run: pnpm test\n")
        rvt.clear_workflow_caches()
        self.assertEqual(rvt.js_run_elsewhere("ws"), [])
        self.assertEqual(rvt.js_note("ws"), "")

    def test_pytest_style_files_unittest_cannot_see_are_not_a_failure(self):
        self.venture("pyt", {"test_a.py": "def test_x():\n    assert False\n"})
        self.assertTrue(rvt.run("pyt")[1])

    def test_a_named_venture_without_a_suite_says_why(self):
        self.venture("own", {"test_x.py": ""})
        (self.wf / "own-ci.yml").write_text(self.OWN_CI)
        with mock.patch("sys.stdout") as out:
            self.assertEqual(rvt.main(["own", "gone"]), 1)
        printed = "".join(c.args[0] for c in out.write.call_args_list if c.args)
        self.assertIn("skip own: no *.test.mjs; its Python tests run in .github/workflows/own-ci.yml", printed)
        self.assertIn("skip gone: no such venture", printed)
        self.assertIn("error: no such venture: gone", printed)

    def test_a_ventures_path_names_the_venture(self):
        for arg in ("ventures/own", "ventures/own/", "./ventures/own", "/x/ventures/own/src/a.mjs", "own"):
            self.assertEqual(rvt.normalize_slug(arg), "own")
        self.venture("own", {"test_x.py": ""})
        (self.wf / "own-ci.yml").write_text(self.OWN_CI)
        with mock.patch("sys.stdout") as out:
            self.assertEqual(rvt.main(["--no-elsewhere", "ventures/own/"]), 0)
        printed = "".join(c.args[0] for c in out.write.call_args_list if c.args)
        self.assertIn("skip own:", printed)
        self.assertNotIn("no such venture", printed)


    def _pages(self, body):
        pages = self.root / ".pages"
        pages.mkdir(exist_ok=True)
        (pages / "faq-visible.test.mjs").write_text(
            "import test from 'node:test'; test('faq', () => { " + body + " });")
        return mock.patch.object(rvt, "PAGES", pages)

    def test_page_checks_fail_a_named_run_of_a_venture_with_html(self):
        # A visible FAQ edited without its JSON-LD twin went red only in CI.
        self.venture("web", {"index.html": "<p>hi</p>",
                             "a.test.mjs": "import test from 'node:test'; test('t', () => {});"})
        with self._pages("throw new Error('FAQPage markup must be visible')"), \
                mock.patch.object(rvt, "ON_ACTIONS", False), mock.patch("sys.stdout") as out:
            self.assertEqual(rvt.main(["--no-elsewhere", "web"]), 1)
        printed = "".join(c.args[0] for c in out.write.call_args_list if c.args)
        self.assertIn("FAIL site page checks", printed)
        self.assertIn("FAQPage markup must be visible", printed)

    def test_page_checks_pass_skip_and_opt_out(self):
        self.venture("web", {"index.html": "<p>hi</p>",
                             "a.test.mjs": "import test from 'node:test'; test('t', () => {});"})
        self.venture("cli", {"a.test.mjs": "import test from 'node:test'; test('t', () => {});"})
        with mock.patch.object(rvt, "ON_ACTIONS", False):
            with self._pages(""), mock.patch("sys.stdout") as out:
                self.assertEqual(rvt.main(["--no-elsewhere", "web"]), 0)
            printed = "".join(c.args[0] for c in out.write.call_args_list if c.args)
            self.assertIn("ok   site page checks", printed)
            # No HTML or CSS in the named venture: nothing for them to read.
            with self._pages("throw new Error('x')"), mock.patch("sys.stdout"):
                self.assertEqual(rvt.main(["--no-elsewhere", "cli"]), 0)
                self.assertEqual(rvt.main(["--no-elsewhere", "--no-page-checks", "web"]), 0)


    def test_a_named_local_run_type_checks_opted_in_files(self):
        # A TS diagnostic went red only in CI: the local pass skipped tsc (2026-11-28).
        self.venture("typed", {"a.mjs": "// @ts-check\nexport const x = 1;\n",
                               "a.test.mjs": "import test from 'node:test'; test('t', () => {});"})
        self.venture("plain", {"a.test.mjs": "import test from 'node:test'; test('t', () => {});"})
        pages = self.root / ".pages"
        pages.mkdir(exist_ok=True)
        (pages / "typecheck.mjs").write_text(
            "console.log('saw ' + process.argv.slice(2).join(' ')); process.exit(1);")
        with mock.patch.object(rvt, "PAGES", pages), mock.patch.object(rvt, "ON_ACTIONS", False):
            with mock.patch("sys.stdout") as out:
                self.assertEqual(rvt.main(["--no-elsewhere", "typed", "plain"]), 1)
            printed = "".join(c.args[0] for c in out.write.call_args_list if c.args)
            self.assertIn("FAIL // @ts-check files", printed)
            self.assertIn("saw typed", printed)
            self.assertNotIn("plain", printed.split("saw ", 1)[1].splitlines()[0])
            with mock.patch("sys.stdout"):
                self.assertEqual(rvt.main(["--no-elsewhere", "plain"]), 0)
                self.assertEqual(rvt.main(["--no-elsewhere", "--no-typecheck", "typed"]), 0)
            with mock.patch.object(rvt, "ON_ACTIONS", True), mock.patch("sys.stdout"):
                self.assertEqual(rvt.main(["--no-elsewhere", "typed"]), 0)

    def test_page_checks_include_the_llms_answers_sync(self):
        # A FAQ edit without re-running llms-answers.mjs merged red (PR #19965).
        self.assertIn("llms-answers.test.mjs", rvt.PAGE_CHECKS)
        self.assertTrue((rvt.ROOT / "platform" / "pages" / "llms-answers.test.mjs").is_file())

    def test_page_checks_include_the_length_ratchets(self):
        # PR #20062 merged a page over the title and description bars (main red).
        for name in ("title-length.test.mjs", "description-length.test.mjs",
                     "og-description-length.test.mjs"):
            self.assertIn(name, rvt.PAGE_CHECKS)
            self.assertTrue((rvt.ROOT / "platform" / "pages" / name).is_file(), name)


class TreeChecks(unittest.TestCase):
    """A named local run runs the unwired check_*.py scripts CI runs
    (2026-11-28: check_cli_entry.py and check_smooth_scroll.py failed only in CI)."""

    def _run(self, results=None, error=None):
        import unwired_checks
        seen = {}

        def fake(**kw):
            seen.update(kw)
            if error:
                raise error
            kw["not_run"].append("check_x.py")
            return results

        with mock.patch.object(unwired_checks, "run_everything", fake), \
                mock.patch("sys.stdout") as out:
            red = rvt.finish_tree_checks(REAL_START())
        return red, "".join(c.args[0] for c in out.write.call_args_list if c.args), seen

    def test_checks_only_cut_to_changed_paths(self):
        red, printed, seen = self._run([("check_a.py", 0, "")])
        self.assertFalse(red)
        self.assertTrue(seen["checks_only"])
        self.assertIn("ok   unwired tree checks: 1/1 pass, 1 read no changed path", printed)

    def test_a_red_check_fails_and_names_how_to_reproduce(self):
        red, printed, _ = self._run([("check_a.py", 0, ""), ("check_b.py", 1, "bad line")])
        self.assertTrue(red)
        self.assertIn("FAIL unwired tree checks: 1/2 pass", printed)
        self.assertIn("check_b.py", printed)
        self.assertIn("bad line", printed)

    def test_a_crash_fails_rather_than_reading_as_a_pass(self):
        red, printed, _ = self._run(error=RuntimeError("boom"))
        self.assertTrue(red)
        self.assertIn("did not run (RuntimeError: boom)", printed)


class Report(unittest.TestCase):
    UNITTEST_RED = ("F\n" + "=" * 70 + "\nFAIL: test_host (tests.test_host.T.test_host)\n" + "-" * 70
                    + "\nTraceback (most recent call last):\nAssertionError: 3 != 4\n\n" + "-" * 70
                    + "\nRan 1 test in 0.001s\n\nFAILED (failures=1)\n")

    def test_a_unittest_failure_is_shown_not_a_later_green_step_s_tail(self):
        # friction 2026-11-16: the summary showed the CAD step's all-OK tail and
        # hid the test_host failure of the step before it.
        out = ("$ python3 -m unittest (in tests)  <- this step failed\n" + self.UNITTEST_RED
               + "$ python3 -m unittest (in cad)\n" + "." * 200 + "\n" + "Ran 200 tests\n\nOK\n" * 300)
        shown = rvt.failures(out)
        self.assertIn("FAIL: test_host", shown)
        self.assertIn("AssertionError: 3 != 4", shown)
        self.assertIn("FAILED (failures=1)", shown)
        self.assertNotIn("Ran 200 tests", shown)

    def test_a_failed_step_without_test_blocks_shows_that_step_s_tail(self):
        out = "$ npm test (in x, from .github/workflows/x.yml)  <- this step failed\nSyntaxError: bad\n$ node --test (in .)\n" + "ok 1\n" * 2000
        shown = rvt.failures(out)
        self.assertIn("SyntaxError: bad", shown)
        self.assertNotIn("ok 1", shown)

    def test_run_marks_the_step_that_failed(self):
        with tempfile.TemporaryDirectory() as d, mock.patch.object(rvt, "VENTURES", Path(d)), \
                mock.patch.object(rvt, "commands", return_value=[(["node", "a"], Path(d) / "v"), (["python3", "b"], Path(d) / "v")]), \
                mock.patch.object(rvt, "run_one", side_effect=[(False, self.UNITTEST_RED), (True, "OK\n")]):
            (Path(d) / "v").mkdir()
            _, ok, out, _ = rvt.run("v")
        self.assertFalse(ok)
        self.assertIn("$ node --test (in .)  <- this step failed", out)
        self.assertNotIn("unittest (in .)  <-", out)
        self.assertIn("FAIL: test_host", rvt.failures(out))

    def test_the_failing_test_is_shown_even_far_from_the_end(self):
        out = "\n".join(["not ok 3 - the broken one", "  error: boom"] + [f"ok {i}" for i in range(500)] + ["# fail 1"])
        shown = rvt.failures(out)
        self.assertIn("the broken one", shown)
        self.assertIn("# fail 1", shown)
        self.assertNotIn("ok 400", shown)


    def test_slowest_table_lists_the_slowest_first(self):
        table = rvt.slowest_table({"a": 1.0, "b": 9.5, "c": 3.25}, 2)
        self.assertEqual(table.splitlines()[2:], ["| b | 9.5 |", "| c | 3.2 |"])

    def test_a_perf_write_up_after_the_timing_marks_the_row_stale(self):
        hist = {"a": [("2026-11-20", "ci-perf-2026-11-20-a.md")], "b": [("2026-11-10", "x.md")], "c": []}
        table = rvt.slowest_table({"a": 9.0, "b": 5.0, "c": 1.0}, 3, passes=hist.get,
                                  taken="2026-11-17T06:13Z")
        self.assertEqual(table.splitlines()[2:], [
            "| a | 9.0 | 1 | 2026-11-20 (after timing: re-time) |",
            "| b | 5.0 | 1 | 2026-11-10 |",
            "| c | 1.0 | 0 |  |"])

    def test_staleness_counts_days_since_taken(self):
        import datetime
        now = datetime.datetime(2026, 11, 28, tzinfo=datetime.timezone.utc)
        self.assertEqual(rvt.staleness("2026-11-17T06:13Z", now), 10)
        self.assertIsNone(rvt.staleness(None, now))
        self.assertIsNone(rvt.staleness("soon", now))

    def test_times_file_full_run_replaces_and_named_run_updates(self):
        with tempfile.TemporaryDirectory() as d:
            path = Path(d) / "times.json"
            rvt.write_times({"a": 1.04, "b": 9.0, "c": 2.0}, ["c"], 4, path, full=True)
            data = rvt.load_times(path)
            self.assertEqual(list(data["seconds"]), ["b", "c", "a"])  # slowest first
            self.assertEqual(data["seconds"]["a"], 1.0)
            self.assertEqual(data["failed"], ["c"])
            # A named run keeps the other rows and clears a fixed suite's failure.
            rvt.write_times({"c": 30.0}, [], 4, path)
            data = rvt.load_times(path)
            self.assertEqual(data["seconds"], {"c": 30.0, "b": 9.0, "a": 1.0})
            self.assertEqual(data["failed"], [])
            rvt.write_times({"z": 0.5}, [], 4, path, full=True)
            self.assertEqual(rvt.load_times(path)["seconds"], {"z": 0.5})

    def test_missing_times_file_reads_empty(self):
        self.assertEqual(rvt.load_times(Path("/nonexistent/times.json")), {"seconds": {}})

class Selection(unittest.TestCase):
    def test_slugs_come_from_paths_under_a_venture(self):
        self.assertEqual(
            rvt.slugs_in(["ventures/a/x.js", "ventures/a/b/y", "ventures/README.md", "docs/z", "ventures/b/i"]),
            ["a", "b"])

    def test_a_venture_that_reaches_into_a_changed_one_runs_too(self):
        # open-house-plans vendors ../wall-framing-takeoff/ and checks the copy;
        # a change to the source alone turned it red on main (2026-11-11).
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            files = {
                "ventures/source/engine.mjs": "export const x = 1;\n",
                "ventures/user/vendor.mjs": 'const src = "../source/engine.mjs";\n',
                "ventures/links-only/index.html": '<a href="../source/">x</a>\n',
                "ventures/other/calc.mjs": "export const y = 2;\n",
            }
            for rel, text in files.items():
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(text)
            subprocess.run(["git", "init", "-q"], cwd=root, check=True)
            subprocess.run(["git", "add", "-A"], cwd=root, check=True)
            self.assertEqual(rvt.with_dependents(["source"], root=root), ["source", "user"])
            self.assertEqual(rvt.with_dependents(["other"], root=root), ["other"])
            self.assertEqual(rvt.with_dependents([], root=root), [])

    def _dependent_repo(self, files):
        d = tempfile.mkdtemp()
        self.addCleanup(__import__("shutil").rmtree, d, True)
        root = Path(d)
        for rel, text in files.items():
            (root / rel).parent.mkdir(parents=True, exist_ok=True)
            (root / rel).write_text(text)
        subprocess.run(["git", "init", "-q"], cwd=root, check=True)
        subprocess.run(["git", "add", "-A"], cwd=root, check=True)
        return root

    def test_a_dependent_runs_only_the_tests_that_can_reach_the_changed_venture(self):
        # 2026-12-06: a README edit in residential-takeoff ran all 1,591 of
        # wall-framing-takeoff's tests because four of its files read
        # ../residential-takeoff/. Only files that can see the change run.
        root = self._dependent_repo({
            "ventures/source/engine.mjs": "export const x = 1;\n",
            "ventures/user/vendor.mjs": 'const src = "../source/engine.mjs";\n',
            "ventures/user/vendor.test.mjs": 'import "./vendor.mjs";\n',
            "ventures/user/chain.mjs": 'import "./vendor.mjs";\n',
            "ventures/user/chain.test.mjs": 'spawnSync("node", ["chain.mjs"]);\n',
            "ventures/user/pages.test.mjs": "for (const f of readdirSync(here)) {}\n",
            "ventures/user/test/deep.mjs": 'import "../chain.mjs";\n',
            "ventures/user/unrelated.test.mjs": 'import "./calc.mjs";\n',
            "ventures/user/calc.mjs": "export const y = 2;\n",
        })
        with mock.patch.object(rvt, "own_workflow_slugs", return_value=frozenset()):
            self.assertEqual(rvt.dependent_tests("user", ["source"], root=root),
                             ["chain.test.mjs", "pages.test.mjs", "test/deep.mjs",
                              "vendor.test.mjs"])
        # A venture with a workflow of its own gets its *.test.mjs files only here.
        with mock.patch.object(rvt, "own_workflow_slugs", return_value=frozenset({"user"})):
            self.assertEqual(rvt.dependent_tests("user", ["source"], root=root),
                             ["chain.test.mjs", "pages.test.mjs", "vendor.test.mjs"])

    def test_a_dependent_runs_whole_when_the_reach_could_be_by_a_bare_module_name(self):
        # `import check` or require("./x") names no file name, so the name
        # search cannot follow it: the whole suite runs.
        for seed in ("ventures/user/check.py", "ventures/user/lib.js", "ventures/user/lib.cjs"):
            root = self._dependent_repo({
                "ventures/source/engine.mjs": "export const x = 1;\n",
                seed: 'SRC = "../source/engine.mjs"\n',
                "ventures/user/a.test.mjs": 'import "./calc.mjs";\n',
            })
            with mock.patch.object(rvt, "own_workflow_slugs", return_value=frozenset()):
                self.assertIsNone(rvt.dependent_tests("user", ["source"], root=root), seed)

    def test_a_dependent_no_test_can_reach_runs_nothing(self):
        root = self._dependent_repo({
            "ventures/source/engine.mjs": "export const x = 1;\n",
            "ventures/user/scripts/sync.mjs": 'const src = "../../source/engine.mjs";\n',
            "ventures/user/a.test.mjs": 'import "./calc.mjs";\n',
        })
        with mock.patch.object(rvt, "own_workflow_slugs", return_value=frozenset()):
            self.assertEqual(rvt.dependent_tests("user", ["source"], root=root), [])

    def test_narrowed_dependents_change_the_command_and_skip_python(self):
        saved = dict(rvt.NARROWED)
        self.addCleanup(lambda: (rvt.NARROWED.clear(), rvt.NARROWED.update(saved)))
        rvt.NARROWED.clear()
        rvt.NARROWED.update({"user": ["a.test.mjs", "b.test.mjs"], "none": []})
        self.assertEqual(rvt.command("user"), [*rvt.NODE_TEST, "a.test.mjs", "b.test.mjs"])
        self.assertEqual(rvt.commands("none"), [])
        self.assertEqual([argv for argv, _ in rvt.commands("user")],
                         [[*rvt.NODE_TEST, "a.test.mjs", "b.test.mjs"]])
        # A venture that changed itself is never narrowed.
        with mock.patch.object(rvt, "dependent_tests", return_value=["x.test.mjs"]) as dt:
            got = rvt.narrow_dependents(["user"], ["user", "dep"])
        self.assertEqual(got, {"dep": ["x.test.mjs"]})
        dt.assert_called_once_with("dep", ["user"], None)

    def test_since_sees_uncommitted_edits_and_untracked_files_off_actions(self):
        # run_workflow_locally.py --for-changes selects ventures-tests.yml from
        # the working tree; a base..HEAD diff then ran "0 suites run, 0 failed"
        # on an uncommitted venture edit (process run 2026-11-18).
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            run = lambda *a: subprocess.run(["git", "-c", "user.name=t", "-c", "user.email=t@t", *a],
                                            cwd=root, check=True, capture_output=True, text=True).stdout
            (root / "ventures/edited").mkdir(parents=True)
            (root / "ventures/edited/calc.mjs").write_text("export const x = 1;\n")
            run("init", "-q")
            run("add", "-A")
            run("commit", "-qm", "base")
            base = run("rev-parse", "HEAD").strip()
            (root / "ventures/edited/calc.mjs").write_text("export const x = 2;\n")
            (root / "ventures/brand-new").mkdir()
            (root / "ventures/brand-new/calc.mjs").write_text("export const y = 1;\n")
            with mock.patch.object(rvt, "ROOT", root), mock.patch.object(rvt, "ON_ACTIONS", False):
                self.assertEqual(rvt.since_slugs(base), ["brand-new", "edited"])
            with mock.patch.object(rvt, "ROOT", root), mock.patch.object(rvt, "ON_ACTIONS", True):
                self.assertEqual(rvt.since_slugs(base), ["edited"])

    def test_no_merge_base_says_how_to_fix_it_instead_of_a_traceback(self):
        # A shallow cloud clone shares no commit with origin/main (run record
        # 2026-11-11: CalledProcessError).
        with self.assertRaises(SystemExit) as cm:
            rvt.changed_slugs("refs/no/such-ref")
        self.assertIn("fetch_ref.py main", str(cm.exception))

    def test_an_all_zero_base_means_every_venture(self):
        # A push that creates a branch reports `before` as forty zeros.
        # Off Actions, the zero base counts as a named run, so it also ran the
        # whole-tree type check, page checks and biome (15 of this suite's
        # 32 s locally); they have tests of their own, so they are skipped
        # here, and the selection itself is asserted instead.
        every = {d.name for d in rvt.VENTURES.iterdir() if d.is_dir()}
        for base in ("0" * 40, ""):
            with self.subTest(base=base), \
                    mock.patch.object(rvt, "since_slugs") as since, \
                    mock.patch.object(rvt, "has_tests", return_value=False) as has, \
                    mock.patch.object(rvt.inherited_keys, "new_hits", return_value=[]) as lint, \
                    mock.patch("sys.stdout"):
                self.assertEqual(rvt.main(["--since", base, "--no-unwired",
                                           "--no-page-checks", "--no-typecheck"]), 0)
            since.assert_not_called()
            self.assertEqual({c.args[0] for c in has.call_args_list}, every)
            self.assertEqual(set(lint.call_args.args[0]), every)

    def test_since_runs_the_checks_no_workflow_names_and_fails_on_a_red_one(self):
        # 30 of 60 check_*.py ran in no PR; #15195 put a stray </head> on main.
        import unwired_checks
        with mock.patch.object(rvt, "since_slugs", return_value=[]), \
                mock.patch.object(unwired_checks, "unwired", return_value=["check_x.py"]), \
                mock.patch.object(unwired_checks, "run_everything",
                                  return_value=[("check_x.py", 1, "a.html: stray </head>")]), \
                mock.patch("builtins.print") as printed:
            self.assertEqual(rvt.main(["--since", "abc123"]), 1)
        self.assertIn("stray </head>", " ".join(str(c.args[0]) for c in printed.call_args_list))
        with mock.patch.object(rvt, "since_slugs", return_value=[]), \
                mock.patch.object(unwired_checks, "run_everything") as ran, \
                mock.patch("sys.stdout"):
            self.assertEqual(rvt.main(["--since", "abc123", "--no-unwired"]), 0)
        ran.assert_not_called()
        # Unknown named slug: exit 1 (a typo must not read as a pass). A named
        # local run runs the tree checks alone, not the unwired unit tests.
        with mock.patch.object(rvt, "ON_ACTIONS", False), \
                mock.patch.object(rvt, "start_tree_checks", REAL_START), \
                mock.patch.object(unwired_checks, "run_everything", return_value=[]) as ran, \
                mock.patch("sys.stdout"):
            self.assertEqual(rvt.main(["someventure-that-is-not-here"]), 1)
            self.assertTrue(ran.call_args.kwargs["checks_only"])
            ran.reset_mock()
            rvt.main(["--no-unwired", "someventure-that-is-not-here"])
        ran.assert_not_called()

    def test_the_biggest_suite_starts_first(self):
        # A fixed worker pool finishes sooner when the longest suite is not
        # the last one submitted (backlog P062 follow-up).
        import tempfile
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            for slug, size in (("a-small", 10), ("b-big", 5000), ("c-mid", 500)):
                (root / slug).mkdir()
                (root / slug / "x.test.mjs").write_text("x" * size)
            order = []
            with mock.patch.object(rvt, "VENTURES", root), \
                    mock.patch.object(rvt, "run", side_effect=lambda s, *_: (order.append(s), (s, True, "", 0.0))[1]), \
                    mock.patch("sys.stdout"):
                rvt.main(["--jobs", "1", "a-small", "b-big", "c-mid"])
        self.assertEqual(order, ["b-big", "c-mid", "a-small"])


@unittest.skipUnless(importlib.util.find_spec("yaml"), "needs PyYAML (ventures-tests CI has none)")
class Elsewhere(unittest.TestCase):
    """Locally, a named venture's own-workflow Python steps run too (2026-11-12:
    photo-editing printed "skip", einvoice-preflight "ok" for Node alone)."""

    WF = ("defaults:\n  run:\n    working-directory: ventures/own\n"
          "jobs:\n  t:\n    env:\n      PYTHONPATH: src\n    steps:\n"
          "      - run: pip install pytest\n"
          "      - run: python3 -m unittest discover -s tests\n")

    venture = FakeVentures.venture

    def setUp(self):
        FakeVentures.setUp(self)
        top = tempfile.TemporaryDirectory()
        self.addCleanup(top.cleanup)
        (Path(top.name) / "ventures").symlink_to(self.root)
        patcher = mock.patch.object(rvt, "ROOT", Path(top.name))
        patcher.start()
        self.addCleanup(patcher.stop)
        self.venture("own", {
            "src/ownpkg/__init__.py": "VALUE = 3\n",
            "tests/test_own.py": "import unittest\nfrom ownpkg import VALUE\n"
                                 "class T(unittest.TestCase):\n"
                                 "    def test_v(self): self.assertEqual(VALUE, 3)\n",
        })
        (self.wf / "own-ci.yml").write_text(self.WF)

    def test_the_test_step_comes_with_its_directory_and_job_env(self):
        [(argv, cwd, env, wf)] = rvt.elsewhere_commands("own")
        self.assertEqual(argv[-1], "python3 -m unittest discover -s tests")
        self.assertEqual(cwd, rvt.ROOT / "ventures/own")
        self.assertEqual(env.get("PYTHONPATH"), "src")
        self.assertEqual(wf, "own-ci.yml")

    def test_it_runs_and_passes_only_with_the_job_env(self):
        _, ok, out, _ = rvt.run("own", elsewhere=True)
        self.assertTrue(ok, out)
        self.assertIn("from .github/workflows/own-ci.yml", out)

    def test_main_runs_a_named_python_only_venture_instead_of_skipping(self):
        with mock.patch.object(rvt, "ON_ACTIONS", False), \
             mock.patch("builtins.print") as printed:
            self.assertEqual(rvt.main(["own"]), 0)
        lines = " ".join(str(c.args[0]) for c in printed.call_args_list)
        self.assertIn("ok   own", lines)
        self.assertIn("1 suites run, 0 failed", lines)

    def test_no_elsewhere_and_ci_keep_the_skip(self):
        for argv, on_actions in ((["--no-elsewhere", "own"], False), (["own"], True)):
            with mock.patch.object(rvt, "ON_ACTIONS", on_actions), \
                 mock.patch("builtins.print") as printed:
                rvt.main(argv)
            lines = " ".join(str(c.args[0]) for c in printed.call_args_list)
            self.assertIn("skip own", lines)
            self.assertIn("0 suites run", lines)

    def test_a_missing_module_retries_with_an_interpreter_that_has_it(self):
        calls = []

        def fake_run(argv, cwd, timeout, env=None):
            calls.append(env or {})
            if len(calls) == 1:
                return False, "/usr/local/bin/python3: No module named pytest"
            return True, "ok"

        with mock.patch.object(rvt, "run_one", fake_run), \
             mock.patch.object(rvt, "interpreter_with", return_value="/opt/py/bin/python3"):
            ok, out = rvt.run_elsewhere_step(["bash", "-ec", "python3 -m pytest"],
                                             rvt.ROOT, {}, 10)
        self.assertTrue(ok)
        self.assertIn("ran with /opt/py/bin/python3", out)
        shim = calls[1]["PATH"].split(":")[0]
        self.assertIn('exec "/opt/py/bin/python3"', (Path(shim) / "python3").read_text())

    def test_an_editable_install_becomes_pythonpath(self):
        (self.wf / "own-ci.yml").write_text(self.WF.replace(
            "pip install pytest", "pip install -e . pytest").replace(
            "    env:\n      PYTHONPATH: src\n", ""))
        [(_, _, env, _)] = rvt.elsewhere_commands("own")
        self.assertEqual(env["PYTHONPATH"].split(":")[0], "src")
        _, ok, out, _ = rvt.run("own", elsewhere=True)
        self.assertTrue(ok, out)

    def test_retries_ask_for_every_module_seen_missing(self):
        outs = iter([(False, "No module named numpy"), (False, "No module named pytest"),
                     (True, "ok")])
        asked = []

        def find(*mods):
            asked.append(mods)
            return "/opt/py/bin/python3"

        with mock.patch.object(rvt, "run_one", lambda *a, **k: next(outs)), \
             mock.patch.object(rvt, "interpreter_with", find):
            ok, out = rvt.run_elsewhere_step(["bash", "-ec", "python3 -m pytest"],
                                             rvt.ROOT, {}, 10)
        self.assertTrue(ok, out)
        self.assertEqual(asked, [("numpy",), ("numpy", "pytest")])

    def test_a_broken_extension_probes_the_extension_not_the_package(self):
        # `import PIL` passed on the interpreter whose Pillow would not load.
        outs = iter([(False, "ImportError: cannot import name '_imaging' from 'PIL' (x)"),
                     (True, "ok")])
        asked = []
        with mock.patch.object(rvt, "run_one", lambda *a, **k: next(outs)), \
             mock.patch.object(rvt, "interpreter_with",
                               lambda *m: asked.append(m) or "/usr/bin/python3"):
            ok, out = rvt.run_elsewhere_step(["bash", "-ec", "python3 -m unittest"],
                                             rvt.ROOT, {}, 10)
        self.assertTrue(ok, out)
        self.assertEqual(asked, [("PIL._imaging",)])
        self.assertIn("lacks PIL", out)

    def test_with_no_interpreter_it_fails_and_says_how_to_get_one(self):
        with mock.patch.object(rvt, "run_one", return_value=(False, "No module named pytest")), \
             mock.patch.object(rvt, "interpreter_with", return_value=None):
            ok, out = rvt.run_elsewhere_step(["bash", "-ec", "python3 -m pytest"],
                                             rvt.ROOT, {}, 10)
        self.assertFalse(ok)
        self.assertIn("pyenv.py pytest", out)


class Skipped(unittest.TestCase):
    """A suite that skips for want of a package says so on its ok line."""

    def test_unittest_verbose_counts_and_reason(self):
        out = ("test_a ... skipped 'build123d not installed'\n"
               "test_b ... skipped 'build123d not installed'\n"
               "test_c ... skipped 'slow'\n----\nRan 96 tests in 1.0s\n\nOK (skipped=3)\n")
        self.assertEqual(rvt.skipped(out), (3, "build123d not installed"))
        self.assertEqual(rvt.skipped_note(out), "; 3 tests skipped (most: 'build123d not installed')")

    def test_tap_and_pytest_totals_add_up(self):
        out = ("ok 1 - draws # SKIP no browser\n# tests 4\n# skipped 1\n"
               "======= 5 passed, 2 skipped in 1.20s =======\n")
        self.assertEqual(rvt.skipped(out), (3, "no browser"))

    def test_ran_counts_add_up_across_runners(self):
        out = ("# tests 4\n# skipped 1\n\u2139 tests 2000\nRan 96 tests in 1.0s\n\nOK\n"
               "======= 5 passed, 2 skipped in 1.20s =======\n")
        self.assertEqual(rvt.ran_note(out), ", 2105 tests")
        self.assertEqual(rvt.ran_note("Ran 1 test in 0.1s\n"), ", 1 test")
        self.assertEqual(rvt.ran_note("no counts here\n"), "")

    def test_nothing_skipped_says_nothing(self):
        self.assertEqual(rvt.skipped_note("# tests 3\n# skipped 0\nRan 4 tests\n\nOK\n"), "")

    def test_failed_run_still_counts_skips(self):
        self.assertEqual(rvt.skipped("FAILED (failures=1, skipped=2)\n")[0], 2)


class NoPyYAML(unittest.TestCase):
    """Without PyYAML a named mixed venture printed "ok" for its Node suite
    alone (doc friction 2026-11-14, open-tennis-robots: 0.4 s, its Python and
    CAD suites never run). Now it reruns under a python3 that has PyYAML, or
    marks the line PART and says so in the summary."""

    venture = FakeVentures.venture

    def setUp(self):
        FakeVentures.setUp(self)
        self.venture("mix", {"a.test.mjs": "import test from 'node:test'; test('x', () => {});\n"})
        (self.wf / "mix-ci.yml").write_text(
            "jobs:\n  t:\n    defaults:\n      run:\n        working-directory: ventures/mix\n"
            "    steps:\n      - run: python3 -m unittest discover -s tests\n")
        real = importlib.util.find_spec
        for p in (mock.patch.object(rvt, "ON_ACTIONS", False),
                  mock.patch.object(rvt.importlib.util, "find_spec",
                                    side_effect=lambda n, *a: None if n == "yaml" else real(n, *a)),
                  mock.patch.object(rvt, "run", side_effect=lambda s, *_: (s, True, "", 0.1))):
            p.start()
            self.addCleanup(p.stop)

    def main_lines(self, argv):
        with mock.patch("builtins.print") as printed:
            code = rvt.main(argv)
        return code, " ".join(str(c.args[0]) for c in printed.call_args_list)

    def test_no_interpreter_with_yaml_marks_the_venture_partial(self):
        with mock.patch.object(rvt, "interpreter_with", return_value=None), \
             mock.patch.object(rvt.os, "execv") as execv:
            code, lines = self.main_lines(["mix"])
        execv.assert_not_called()
        self.assertEqual(code, 0)
        self.assertNotIn("ok   mix", lines)
        self.assertIn("PART mix", lines)
        self.assertIn("mix-ci.yml NOT run (no PyYAML)", lines)
        self.assertIn("1 only partly run", lines)

    def test_another_interpreter_with_yaml_reruns_the_script(self):
        with mock.patch.object(rvt, "interpreter_with", return_value="/other/python3"), \
             mock.patch.dict(rvt.os.environ, {}, clear=False), \
             mock.patch.object(rvt.os, "execv", side_effect=SystemExit(0)) as execv:
            rvt.os.environ.pop(rvt.REEXEC_ENV, None)
            with self.assertRaises(SystemExit), mock.patch("builtins.print"):
                rvt.main(["mix"])
        py, args = execv.call_args.args
        self.assertEqual(py, "/other/python3")
        self.assertEqual(args[-1], "mix")
        self.assertTrue(args[1].endswith("run_venture_tests.py"))

    def test_a_rerun_never_reruns_again(self):
        with mock.patch.object(rvt, "interpreter_with", return_value="/other/python3"), \
             mock.patch.dict(rvt.os.environ, {rvt.REEXEC_ENV: "1"}), \
             mock.patch.object(rvt.os, "execv") as execv:
            _, lines = self.main_lines(["mix"])
        execv.assert_not_called()
        self.assertIn("PART mix", lines)

    def test_ci_mode_is_untouched(self):
        with mock.patch.object(rvt, "interpreter_with") as finder, \
             mock.patch.object(rvt, "inherited_keys") as ik:
            ik.new_hits.return_value = []
            _, lines = self.main_lines(["--since", "0" * 40, "--no-unwired"])
        finder.assert_not_called()
        self.assertNotIn("PART", lines)


class JsSteps(unittest.TestCase):
    """A named local run runs the venture's own pnpm/npm test steps (2026-12-01: payapps', cmmc's
    and seller-books' vitest suites were PART and run by hand, or not at all)."""

    venture = FakeVentures.venture
    PASS = "const test = require('node:test'); test('t', () => {});\n"
    FAIL = "const test = require('node:test'); test('t', () => { throw new Error('boom'); });\n"
    WF = ("jobs:\n  t:\n    defaults:\n      run:\n        working-directory: ventures/ws/app\n"
          "    steps:\n      - run: npm ci\n      - run: node --test unit.test.js\n"
          "      - run: npx playwright test\n")

    def setUp(self):
        FakeVentures.setUp(self)
        top = tempfile.TemporaryDirectory()
        self.addCleanup(top.cleanup)
        (Path(top.name) / "ventures").symlink_to(self.root)
        patcher = mock.patch.object(rvt, "ROOT", Path(top.name))
        patcher.start()
        self.addCleanup(patcher.stop)
        (self.wf / "ws-ci.yml").write_text(self.WF)
        self.bin = self.root / ".bin"
        self.bin.mkdir()
        rvt.JS_RESULT.clear()

    def fake_npm(self, body):
        npm = self.bin / "npm"
        npm.write_text("#!/bin/sh\n" + body)
        npm.chmod(0o755)
        env = mock.patch.dict("os.environ", {"PATH": f"{self.bin}:{__import__('os').environ['PATH']}"})
        env.start()
        self.addCleanup(env.stop)

    def main(self, *argv):
        with mock.patch.object(rvt, "ON_ACTIONS", False), mock.patch("builtins.print") as printed:
            code = rvt.main([*argv, "ws"])
        return code, " ".join(str(c.args[0]) for c in printed.call_args_list if c.args)

    def test_the_steps_run_and_only_the_browser_one_is_named(self):
        self.venture("ws", {"app/unit.test.js": self.PASS})
        code, lines = self.main()
        self.assertEqual(code, 0, lines)
        self.assertIn("incl. 1 pnpm/npm test step(s) of ws-ci.yml", lines)
        self.assertIn("NOT run here (browser end-to-end steps are left to CI): 1 step(s)", lines)
        self.assertNotIn("node --test unit.test.js`", lines)

    def test_a_failing_step_fails_the_venture(self):
        self.venture("ws", {"app/unit.test.js": self.FAIL})
        code, lines = self.main()
        self.assertEqual(code, 1)
        self.assertIn("FAIL ws", lines)
        self.assertIn("boom", lines)

    def test_no_js_leaves_them_named(self):
        self.venture("ws", {"app/unit.test.js": self.PASS,
                            "x.test.mjs": "import test from 'node:test'; test('t', () => {});\n"})
        code, lines = self.main("--no-js")
        self.assertEqual(code, 0, lines)
        self.assertIn("NOT run here: 2 step(s) of ws-ci.yml", lines)
        self.assertNotIn("pnpm/npm test step(s)", lines)

    def test_the_workspace_is_installed_first(self):
        self.venture("ws", {"app/unit.test.js": self.PASS, "package-lock.json": "{}"})
        self.fake_npm("mkdir node_modules\n")
        code, lines = self.main()
        self.assertEqual(code, 0, lines)
        self.assertTrue((self.root / "ws" / "node_modules").is_dir())
        self.assertIn("incl. 1 pnpm/npm test step(s)", lines)

    def test_an_unreachable_registry_is_part_not_fail(self):
        self.venture("ws", {"app/unit.test.js": self.FAIL, "package-lock.json": "{}"})
        self.fake_npm("echo 'npm ERR! code ENOTFOUND' >&2\nexit 1\n")
        code, lines = self.main()
        self.assertEqual(code, 0, lines)
        self.assertIn("PART ws", lines)
        self.assertIn("could not reach the registry", lines)

    def test_a_lockfile_out_of_step_fails(self):
        self.venture("ws", {"app/unit.test.js": self.PASS, "package-lock.json": "{}"})
        self.fake_npm("echo 'npm ERR! lockfile out of sync with package.json' >&2\nexit 1\n")
        code, lines = self.main()
        self.assertEqual(code, 1, lines)
        self.assertIn("FAIL ws", lines)


class RedElsewhere(unittest.TestCase):
    OUT = ("not ok 19 - no venture page outside the baseline has a title over 70 characters\n"
           "+ 'ventures/jobshop/site/quote.html'\n")

    def test_names_only_another_venture(self):
        self.assertEqual(rvt.red_elsewhere(self.OUT, ["payapps"], []), ["jobshop"])

    def test_names_a_named_venture(self):
        self.assertEqual(rvt.red_elsewhere(self.OUT, ["jobshop", "payapps"], []), [])

    def test_names_a_file_this_branch_changed(self):
        changed = ["ventures/jobshop/site/quote.html", "platform/x.py"]
        self.assertEqual(rvt.red_elsewhere(self.OUT, ["payapps"], changed), [])

    def test_names_no_venture(self):
        self.assertEqual(rvt.red_elsewhere("not ok 1 - css lint\n", ["payapps"], []), [])


if __name__ == "__main__":
    unittest.main()
