"""Tests for platform/ci/quality_mutate.py: seeded bugs run in a shadow copy, never the tree."""
import contextlib
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

spec = importlib.util.spec_from_file_location("quality_mutate", Path(__file__).with_name("quality_mutate.py"))
qm = importlib.util.module_from_spec(spec)
spec.loader.exec_module(qm)

CALC = "def fee(x):\n    if x > 100:\n        return 5\n    return 0\n"
TEST = ("import sys, unittest\nsys.path.insert(0, '../b')\nfrom calc import fee\nfrom helper import k\n"
        "class T(unittest.TestCase):\n"
        "    def test_fee(self):\n        self.assertEqual(fee(101), 5)\n        self.assertEqual(fee(100), 0)\n"
        "    def test_k(self):\n        self.assertEqual(k(), 7)\n")


class Fixture(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.repo = Path(self._tmp.name) / "repo"
        a, b = self.repo / "ventures" / "a", self.repo / "ventures" / "b"
        a.mkdir(parents=True)
        b.mkdir(parents=True)
        (a / "calc.py").write_text(CALC)
        (a / "test_calc.py").write_text(TEST)
        (a / "node_modules" / "pkg").mkdir(parents=True)
        (a / "__pycache__").mkdir()
        (b / "helper.py").write_text("def k():\n    return 7\n")
        (self.repo / "README.md").write_text("top\n")
        self._old_repo = qm.REPO
        qm.REPO = self.repo

    def tearDown(self):
        qm.REPO = self._old_repo
        self._tmp.cleanup()

    def mutate(self, *args):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = qm.main([str(self.repo / "ventures/a/calc.py"), *args, "--json", "--",
                            sys.executable, "-m", "unittest", "-q"])
        return code, out.getvalue()


class ShadowTest(Fixture):
    def test_root_is_copied_and_the_rest_linked(self):
        dest = Path(self._tmp.name) / "shadow"
        qm.build_shadow(self.repo, Path("ventures/a"), dest)
        assert (dest / "README.md").is_symlink()
        assert (dest / "ventures" / "b").is_symlink()
        assert not (dest / "ventures").is_symlink()
        calc = dest / "ventures" / "a" / "calc.py"
        assert calc.is_file() and not calc.is_symlink()
        assert (dest / "ventures" / "a" / "node_modules").is_symlink()
        assert not (dest / "ventures" / "a" / "__pycache__").exists()

    def test_default_root(self):
        assert qm.default_root(Path("ventures/x/src/a.mjs")) == Path("ventures/x")
        assert qm.default_root(Path("platform/ci/x.py")) == Path("platform/ci")


class MutateTextTest(unittest.TestCase):
    def test_once_and_line(self):
        text, line = qm.mutate_text(CALC, "x > 100", "x >= 100", None)
        assert "x >= 100" in text and line == 2

    def test_ambiguous_needs_occurrence(self):
        with self.assertRaises(ValueError):
            qm.mutate_text("a\na\n", "a", "b", None)
        assert qm.mutate_text("a\na\n", "a", "b", 2) == ("a\nb\n", 2)
        try:
            qm.mutate_text("a\nx\na\n", "a", "b", None)
        except ValueError as e:
            assert "--occurrence 1: line 1, --occurrence 2: line 3" in str(e)
        else:
            raise AssertionError("ambiguous --old should raise")

    def test_missing(self):
        with self.assertRaises(ValueError):
            qm.mutate_text(CALC, "nope", "x", None)

    def test_missing_multiline_old_says_why(self):
        text = "if (a) {\n    return b;\n}\n"
        cases = [("if (a) {\\n    return b;", "literal backslash-n"),
                 ("if (a) {\n  return b;", "different whitespace")]
        for old, why in cases:
            with self.assertRaises(ValueError) as e:
                qm.mutate_text(text, old, "x", None)
            self.assertIn(why, str(e.exception))
        with self.assertRaises(ValueError) as e:
            qm.mutate_text(text.replace("\n", "\r\n"), "if (a) {\n    return b;", "x", None)
        self.assertIn("CRLF", str(e.exception))
        with self.assertRaises(ValueError) as e:
            qm.mutate_text(text, "nope", "x", None)
        self.assertEqual(str(e.exception), "--old does not occur in the file")


class MissingInstallTest(unittest.TestCase):
    def setUp(self):
        self._tmp = tempfile.TemporaryDirectory()
        self.repo = Path(self._tmp.name)
        self.app = self.repo / "ventures/w/apps/x"
        self.app.mkdir(parents=True)
        (self.app / "package.json").write_text('{"devDependencies": {"vitest": "5"}}')

    def tearDown(self):
        self._tmp.cleanup()

    def test_workspace_lockfile_without_node_modules(self):
        (self.repo / "ventures/w/pnpm-lock.yaml").write_text("")
        got = qm.missing_install(self.repo, Path("ventures/w/apps/x"))
        self.assertEqual(got, ((self.repo / "ventures/w").resolve(), "pnpm install --frozen-lockfile"))
        (self.repo / "ventures/w/node_modules").mkdir()
        self.assertIsNone(qm.missing_install(self.repo, Path("ventures/w/apps/x")))

    def test_lockfile_at_the_checkout_top(self):
        # a private-monorepo clone: pnpm-lock.yaml at the root, above apps/<name>
        (self.repo / "pnpm-lock.yaml").write_text("")
        got = qm.missing_install(self.repo, Path("ventures/w/apps/x"))
        self.assertEqual(got[1], "pnpm install --frozen-lockfile")

    def test_bare_package_json(self):
        got = qm.missing_install(self.repo, Path("ventures/w/apps/x"))
        self.assertEqual(got, (self.app.resolve(), "npm install"))
        (self.app / "package.json").write_text('{"name": "no-deps"}')
        self.assertIsNone(qm.missing_install(self.repo, Path("ventures/w/apps/x")))


class MainTest(Fixture):
    def test_caught_and_tree_untouched(self):
        code, out = self.mutate("--old", "x > 100", "--new", "x >= 100")
        assert code == 0, out
        row = json.loads(out.strip().splitlines()[-1])
        assert row["caught"] is True and row["where"] == "calc.py:2"
        assert (self.repo / "ventures/a/calc.py").read_text() == CALC

    def test_survivor(self):
        # 5 -> 5.0 compares equal, so no test can fail: the mutant survives
        code, out = self.mutate("--old", "return 5\n", "--new", "return 5.0\n")
        assert code == 1, out
        assert json.loads(out.strip().splitlines()[-1])["caught"] is False

    def test_cd_command_from_an_audit_row_runs_from_the_top(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = qm.main([str(self.repo / "ventures/a/calc.py"), "--old", "x > 100", "--new", "x >= 100",
                            "--json", "--", f"cd ventures/a && {sys.executable} -m unittest -q"])
        self.assertEqual(code, 0, out.getvalue())
        row = json.loads(out.getvalue().strip().splitlines()[-1])
        self.assertTrue(row["caught"])
        self.assertTrue(row["test_cmd"].startswith("cd ventures/a && "))

    def test_unquoted_cd_words_also_work(self):
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = qm.main([str(self.repo / "ventures/a/calc.py"), "--old", "x > 100", "--new", "x >= 100",
                            "--json", "--", "cd", "ventures/a", "&&", sys.executable, "-m", "unittest", "-q"])
        self.assertEqual(code, 0, out.getvalue())

    def test_env_prefix_runs_through_a_shell(self):
        # `PYTHONPATH=src cmd` exec'd without a shell is "no such program" (doc_friction 2026-11-16)
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = qm.main([str(self.repo / "ventures/a/calc.py"), "--old", "x > 100", "--new", "x >= 100",
                            "--json", "--", "MUTATE_PROBE=1", sys.executable, "-m", "unittest", "-q"])
        self.assertEqual(code, 0, out.getvalue())
        self.assertTrue(qm.is_shell(["PYTHONPATH=src", "python3"]))
        self.assertFalse(qm.is_shell(["python3", "-m", "pytest", "--x=1"]))

    def test_red_baseline_is_not_a_catch(self):
        (self.repo / "ventures/b/helper.py").write_text("def k():\n    return 8\n")
        code, _ = self.mutate("--old", "x > 100", "--new", "x >= 100")
        assert code == 2

    def test_a_baseline_that_ran_no_tests_is_refused(self):
        # unittest discovering nothing exits 0 with "Ran 0 tests": not a suite to grade with
        (self.repo / "ventures/a/test_calc.py").rename(self.repo / "ventures/a/calc_cases.py")
        code, _ = self.mutate("--old", "x > 100", "--new", "x >= 100")
        assert code == 2

    def test_a_quoted_glob_without_a_shell_is_expanded(self):
        # `-- node --test "'*.test.mjs'"` reached node with its quotes on and ran 0 tests
        # (quality rounds 62 and 114); the words are now unquoted and globbed like a shell's
        for pattern in ("test_*.py", "'test_*.py'", '"test_*.py"'):
            out = io.StringIO()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
                code = qm.main([str(self.repo / "ventures/a/calc.py"), "--old", "x > 100", "--new", "x >= 100",
                                "--json", "--", sys.executable, "-m", "unittest", "-q", pattern])
            self.assertEqual(code, 0, (pattern, out.getvalue()))
            self.assertTrue(json.loads(out.getvalue().strip().splitlines()[-1])["caught"])

    def test_repo_root_mutates_a_subject_in_another_checkout(self):
        # private-monorepo flagships live outside this repository (doc_friction 2026-11-26)
        qm.REPO = Path(self._tmp.name) / "elsewhere"
        args = ["ventures/a/calc.py", "--old", "x > 100", "--new", "x >= 100", "--json", "--",
                sys.executable, "-m", "unittest", "-q"]
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            with self.assertRaises(SystemExit):
                qm.main(args)
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = qm.main(["--repo-root", str(self.repo), *args])
        self.assertEqual(code, 0, out.getvalue())
        self.assertEqual(json.loads(out.getvalue().strip().splitlines()[-1])["where"], "calc.py:2")
        self.assertEqual((self.repo / "ventures/a/calc.py").read_text(), CALC)

    def test_shell_words(self):
        d = self.repo / "ventures/a"
        self.assertEqual(qm.shell_words(["x", "'*.py'"], d), ["x", "calc.py", "test_calc.py"])
        self.assertEqual(qm.shell_words(["x", "*.nomatch"], d), ["x", "*.nomatch"])
        self.assertEqual(qm.shell_words(["x", "--glob=*.py", "'a b'"], d), ["x", "--glob=*.py", "a b"])
        self.assertEqual(qm.shell_words(["x", "'"], d), ["x", "'"])

    def test_repo_relative_test_path_gets_a_hint(self):
        # `-s ventures/a` inside ventures/a: discovery fails, and the hint says what to write
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = qm.main([str(self.repo / "ventures/a/calc.py"), "--old", "x > 100", "--new", "x >= 100",
                            "--", sys.executable, "-m", "unittest", "discover", "-s", "ventures/a"])
        self.assertEqual(code, 2)
        self.assertIn("hint: the command runs in ventures/a/, so `ventures/a` is written from the "
                      "repository root; write `.`", err.getvalue())

    def test_red_baseline_without_node_modules_says_install(self):
        a = self.repo / "ventures/a"
        (a / "package.json").write_text('{"devDependencies": {"vitest": "5"}}')
        (a / "package-lock.json").write_text("{}")
        (a / "node_modules/pkg").rmdir()
        (a / "node_modules").rmdir()
        (self.repo / "ventures/b/helper.py").write_text("def k():\n    return 8\n")
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = qm.main([str(a / "calc.py"), "--old", "x > 100", "--new", "x >= 100",
                            "--", sys.executable, "-m", "unittest", "-q"])
        self.assertEqual(code, 2)
        self.assertIn("hint: ventures/a/ has no node_modules", err.getvalue())
        self.assertIn("`cd ventures/a && npm ci`", err.getvalue())

    def test_a_test_program_that_does_not_exist_is_a_red_baseline(self):
        err = io.StringIO()
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(err):
            code = qm.main([str(self.repo / "ventures/a/calc.py"), "--old", "x > 100", "--new", "x >= 100",
                            "--", "./node_modules/.bin/vitest", "run"])
        self.assertEqual(code, 2)
        self.assertIn("cannot start ./node_modules/.bin/vitest", err.getvalue())

    def test_repo_relative_args(self):
        cwd = Path("ventures/a")
        self.assertEqual(qm.repo_relative_args(["pytest", "ventures/a/tests", "-q"], cwd),
                         [("ventures/a/tests", "tests")])
        self.assertEqual(qm.repo_relative_args(["node --test 'ventures/a/x.test.mjs'"], cwd),
                         [("ventures/a/x.test.mjs", "x.test.mjs")])
        self.assertEqual(qm.repo_relative_args(["pytest", "tests", "ventures/ab/t"], cwd), [])
        self.assertEqual(qm.repo_relative_args(["pytest", "./ventures/a/"], cwd), [("./ventures/a/", ".")])

    def test_no_tests_patterns(self):
        assert qm.ran_no_tests("# tests 0\n# pass 0\n")
        assert qm.ran_no_tests("Ran 0 tests in 0.000s\n\nOK")
        assert not qm.ran_no_tests("# tests 10\n# pass 10\n")
        assert not qm.ran_no_tests("Ran 10 tests in 0.1s")


class TimeoutTest(Fixture):
    def test_mutant_timeout_scales_with_the_baseline(self):
        self.assertEqual(qm.mutant_timeout(None, 900), 900)
        self.assertEqual(qm.mutant_timeout(2.0, 900), 38)
        self.assertEqual(qm.mutant_timeout(400.0, 900), 900)

    def test_a_hang_under_a_shell_wrapper_is_killed_and_caught(self):
        # The mutant makes the import sleep; a `cd ... &&` command runs through
        # bash as a compound (bash forks), so the timeout must kill the python
        # under it, not just bash, or it is orphaned and runs on.
        import time
        orig = qm.mutant_timeout
        qm.mutant_timeout = lambda b, cap: 3
        try:
            out = io.StringIO()
            start = time.monotonic()
            with contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
                code = qm.main([str(self.repo / "ventures/a/calc.py"), "--old", "def fee(x):",
                                "--new", "import time; time.sleep(60)\ndef fee(x):", "--json", "--",
                                "cd", "ventures/a", "&&", sys.executable, "-m", "unittest", "-q"])
            took = time.monotonic() - start
        finally:
            qm.mutant_timeout = orig
        self.assertEqual(code, 0)
        row = json.loads(out.getvalue().strip().splitlines()[-1])
        self.assertTrue(row["caught"])
        self.assertIn("timed out after 3 s", row["note"])
        self.assertLess(took, 30)


class PnpmHintTest(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.TemporaryDirectory()
        self.repo = Path(self.d.name)
        v = self.repo / "ventures" / "v"
        (v / "apps" / "app" / "src").mkdir(parents=True)
        (v / "pnpm-workspace.yaml").write_text("packages: [apps/*]\n")
        (v / "package.json").write_text("{}")
        (v / "apps" / "app" / "package.json").write_text("{}")
        self.rel = Path("ventures/v/apps/app/src/m.ts")
        (self.repo / self.rel).write_text("x")
        self.cwd = Path("ventures/v")

    def tearDown(self):
        self.d.cleanup()

    def test_npx_from_venture_root_names_app_and_pnpm_exec(self):
        h = qm.pnpm_hint(self.repo, self.cwd, self.rel, ["npx", "vitest", "run", "src/m.test.ts"])
        self.assertIn("cd apps/app && pnpm exec vitest run src/m.test.ts", h)

    def test_pnpm_in_owner_package_and_sh_get_none(self):
        app = Path("ventures/v/apps/app")
        self.assertIsNone(qm.pnpm_hint(self.repo, app, self.rel, ["pnpm", "exec", "vitest", "run"]))
        self.assertIsNone(qm.pnpm_hint(self.repo, self.cwd, self.rel, ["sh", "-c", "cd apps/app && pnpm test"]))

    def test_not_a_pnpm_workspace(self):
        (self.repo / "ventures/v/pnpm-workspace.yaml").unlink()
        self.assertIsNone(qm.pnpm_hint(self.repo, self.cwd, self.rel, ["npx", "vitest", "run"]))


if __name__ == "__main__":
    unittest.main()
