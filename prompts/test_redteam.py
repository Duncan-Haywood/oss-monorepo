"""Tests for redteam.py: mutation sites, campaigns, the blue-team rerun, the tally."""

from __future__ import annotations

import io
import json
import subprocess
import tempfile
import time
import unittest
from unittest import mock
from pathlib import Path

import redteam

CALC = """\
// A comment: a < b && c === d never mutates.
export function net(gross, fees) {
  return gross - fees;
}
export const isLarge = (n) => n > 100;
export const label = "a < b";
"""

# Covers `net` only, so the `>` in `isLarge` on line 5 escapes.
CALC_TEST = """\
import { test } from "node:test";
import assert from "node:assert/strict";
import { net, isLarge } from "./calc.mjs";
test("net", () => { assert.equal(net(10, 3), 7); });
"""

HIGH_TEST = """
test("boundary", () => { assert.equal(isLarge(101), true); assert.equal(isLarge(100), false); });
"""


class SitesTest(unittest.TestCase):
    def test_comments_and_strings_are_left_alone(self):
        found = redteam.sites(CALC, "js")
        self.assertEqual({(s.line, s.operator) for s in found},
                         {(3, "minus-to-plus"), (5, "gt-to-ge"), (5, "const-plus-one")})

    def test_apply_changes_one_line_and_refuses_a_moved_line(self):
        site = next(s for s in redteam.sites(CALC, "js") if s.line == 3)
        self.assertIn("gross + fees", redteam.apply(CALC, site).split("\n")[2])
        with self.assertRaises(ValueError):
            redteam.apply(CALC.replace("gross - fees", "gross-fees"), site)

    def test_docstrings_and_block_comments_are_left_alone(self):
        py = '"""Doc.\n\nx == y and 3\n"""\ndef f():\n    """a == b."""\n    return a == b\n'
        self.assertEqual([(s.line, s.operator) for s in redteam.sites(py, "py")], [(7, "eq-flip")])
        js = "/**\n * a < b\n */\nconst x = a < b;\n"
        self.assertEqual([(s.line, s.operator) for s in redteam.sites(js, "js")], [(4, "lt-to-le")])

    def test_python_operators(self):
        found = redteam.sites("x = a == b and max(c, 2)\n# y = a == b\n", "py")
        self.assertEqual({s.operator for s in found},
                         {"eq-flip", "and-to-or", "max-to-min", "const-plus-one"})


class SuiteForTest(unittest.TestCase):
    def test_pytest_style_suite_is_not_run_by_unittest_without_pytest(self):
        import tempfile
        from pathlib import Path
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            (repo / "m.py").write_text("x = 1\n")
            (repo / "test_m.py").write_text("def test_x():\n    assert True\n")
            with mock.patch.object(redteam, "_has_pytest", return_value=False):
                self.assertIsNone(redteam.suite_for(repo / "m.py", repo))
            with mock.patch.object(redteam, "_has_pytest", return_value=True):
                self.assertIsNotNone(redteam.suite_for(repo / "m.py", repo))
            (repo / "test_m.py").write_text("import unittest\nclass T(unittest.TestCase):\n    pass\n")
            with mock.patch.object(redteam, "_has_pytest", return_value=False):
                self.assertIsNotNone(redteam.suite_for(repo / "m.py", repo))

    def test_venture_js_runs_only_the_suites_that_reach_the_file(self):
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            app = repo / "ventures" / "v" / "apps" / "a"
            app.mkdir(parents=True)
            (app / "calc.mjs").write_text("export const f = (x) => x + 1;\n")
            (app / "wrap.mjs").write_text('import { f } from "./calc.mjs";\nexport const g = f;\n')
            (app / "other.mjs").write_text("export const h = 2;\n")
            (app / "wrap.test.mjs").write_text('import { g } from "./wrap.mjs";\n')
            (app / "page.test.mjs").write_text('readFileSync(new URL("./calc.mjs", import.meta.url));\n')
            (app / "other.test.mjs").write_text('import { h } from "./other.mjs";\n')
            argv, _ = redteam.suite_for(app / "calc.mjs", repo)
            self.assertEqual(argv, ["node", "--test", "ventures/v/apps/a/page.test.mjs",
                                    "ventures/v/apps/a/wrap.test.mjs"])
            # A file no suite references keeps the whole-venture glob (nothing to narrow).
            (app / "lone.mjs").write_text("export const z = 0;\n")
            argv, _ = redteam.suite_for(app / "lone.mjs", repo)
            self.assertEqual(argv, ["node", "--test", "ventures/v/**/*.test.mjs"])

    def test_js_in_a_vitest_app_never_falls_back_to_the_venture_glob(self):
        # payapps' vendored takeoff (2026-12-03): the glob ran scripts/*.test.mjs,
        # which never load the file, and all 8 mutants read as escaped.
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            v = repo / "ventures" / "v"
            (v / "scripts").mkdir(parents=True)
            (v / "scripts" / "lint.test.mjs").write_text('import "./lint.mjs";\n')
            app = v / "apps" / "a"
            (app / "src" / "vendor").mkdir(parents=True)
            (app / "package.json").write_text("{}")
            (app / redteam.VITEST_UNIT_CONFIG).write_text("")
            roof = app / "src" / "vendor" / "roof.mjs"
            roof.write_text("export const r = 1;\n")
            # vitest not installed: unguarded, not the unrelated node glob
            self.assertIsNone(redteam.suite_for(roof, repo))
            bin_ = app / "node_modules" / ".bin"
            bin_.mkdir(parents=True)
            (bin_ / "vitest").write_text("")
            self.assertIsNone(redteam.suite_for(roof, repo))  # no vitest test imports it
            (app / "src" / "plan.test.ts").write_text('import { r } from "./vendor/roof.mjs";\n')
            argv, cwd = redteam.suite_for(roof, repo)
            self.assertEqual((argv[1:], cwd),
                             (["run", "--config", redteam.VITEST_UNIT_CONFIG, "src/plan.test.ts"], app))
            # A *.test.mjs that reaches it still wins.
            (app / "roof.test.mjs").write_text('import "./src/vendor/roof.mjs";\n')
            argv, _ = redteam.suite_for(roof, repo)
            self.assertEqual(argv, ["node", "--test", "ventures/v/apps/a/roof.test.mjs"])



def _running(pid: int) -> bool:
    """Alive and not a zombie (a killed orphan waits for its new parent to reap it)."""
    import os
    stat = Path(f"/proc/{pid}/stat")
    if stat.parent.parent.joinpath("self").exists():
        try:
            return stat.read_text().rsplit(")", 1)[1].split()[0] != "Z"
        except (FileNotFoundError, ProcessLookupError):
            return False
    try:
        os.kill(pid, 0)
    except ProcessLookupError:
        return False
    return True


class CampaignTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.repo = Path(tmp.name)
        self.venture = self.repo / "ventures" / "demo"
        self.venture.mkdir(parents=True)
        (self.venture / "calc.mjs").write_text(CALC)
        (self.venture / "calc.test.mjs").write_text(CALC_TEST)
        for cmd in (["init", "-q"], ["add", "."],
                    ["-c", "user.email=t@t", "-c", "user.name=t", "commit", "-qm", "init"]):
            subprocess.run(["git", *cmd], cwd=self.repo, check=True)
        self.target = self.venture / "calc.mjs"

    def test_targets_and_suites(self):
        self.assertEqual(redteam.list_targets(self.repo), [self.target])
        self.assertIsNone(redteam.suite_for(self.venture / "calc.test.mjs", self.repo))

    def test_typescript_package_with_a_node_test_script_is_a_target(self):
        # 2026-11-27: the paid bets' TypeScript packages were unreachable.
        pkg = self.repo / "ventures" / "bet" / "packages" / "billing"
        (pkg / "src").mkdir(parents=True)
        (pkg / "test").mkdir()
        script = 'node --test "test/**/*.test.ts"'
        (pkg / "package.json").write_text(json.dumps({"scripts": {"test": script}}))
        (pkg / "src" / "price.ts").write_text("export const f = (n: number) => n > 1;\n")
        (pkg / "src" / "types.d.ts").write_text("export type X = 1;\n")
        (pkg / "test" / "helper.ts").write_text("export const h = 1;\n")
        self.assertEqual(redteam.suite_for(pkg / "src" / "price.ts", self.repo),
                         (["node", "--test", "test/**/*.test.ts"], pkg))
        # Anything past a plain node --test is refused, never run through a shell.
        for bad in ('node --test "test/*.test.ts"; curl x', "node --test a.ts && rm -rf /",
                    "node --test $(id).ts"):
            (pkg / "package.json").write_text(json.dumps({"scripts": {"test": bad}}))
            self.assertIsNone(redteam.suite_for(pkg / "src" / "price.ts", self.repo), bad)
        for name in ("src/types.d.ts", "test/helper.ts"):
            self.assertIsNone(redteam.suite_for(pkg / name, self.repo))
        app = self.repo / "ventures" / "bet" / "apps" / "web"
        (app / "src").mkdir(parents=True)
        (app / "package.json").write_text(json.dumps({"scripts": {"test": "vitest run"}}))
        (app / "src" / "a.ts").write_text("export const a = 1 > 0;\n")
        self.assertIsNone(redteam.suite_for(app / "src" / "a.ts", self.repo))  # needs install
        # Installed, with a unit config and a sibling test: the sibling runs under vitest.
        (app / "vitest.unit.config.ts").write_text("export default {};\n")
        (app / "src" / "a.test.ts").write_text("import './a';\n")
        (app / "src" / "b.ts").write_text("export const b = 2 > 1;\n")
        self.assertIsNone(redteam.suite_for(app / "src" / "a.ts", self.repo))  # no node_modules
        # ...and targets can say so: a.ts is out of reach only for want of an install.
        self.assertEqual(redteam.vitest_gap(app / "src" / "a.ts", self.repo), app)
        self.assertIsNone(redteam.vitest_gap(app / "src" / "b.ts", self.repo))  # no sibling
        self.assertIsNone(redteam.vitest_gap(app / "src" / "a.test.ts", self.repo))
        vitest = app / "node_modules" / ".bin" / "vitest"
        vitest.parent.mkdir(parents=True)
        vitest.write_text("#!/bin/sh\n")
        self.assertEqual(redteam.suite_for(app / "src" / "a.ts", self.repo),
                         ([str(vitest), "run", "--config", "vitest.unit.config.ts", "src/a.test.ts"],
                          app))
        self.assertIsNone(redteam.suite_for(app / "src" / "b.ts", self.repo))  # no sibling test
        self.assertIsNone(redteam.vitest_gap(app / "src" / "a.ts", self.repo))  # installed now
        # Another suite in the directory that imports a.ts runs with the sibling; one that
        # imports a file merely named like it ("./ab") does not.
        (app / "src" / "c.test.ts").write_text('import { a } from "./a.js";\n')
        (app / "src" / "d.test.ts").write_text('import { ab } from "./ab";\n')
        self.assertEqual(redteam.suite_for(app / "src" / "a.ts", self.repo)[0][-2:],
                         ["src/a.test.ts", "src/c.test.ts"])
        self.assertIsNone(redteam.suite_for(app / "src" / "a.test.ts", self.repo))
        # A suite elsewhere in the unit include that imports a.ts through an alias
        # (`@shared/plans` from test/unit/, red team 2026-11-29) or a relative path runs
        # too; a worker-pool suite (another config) and an alias to a namesake do not.
        (app / "aliases.ts").write_text(
            'export const alias = {\n  "@src": fileURLToPath(new URL("./src", import.meta.url)),\n'
            '  "@other": fileURLToPath(new URL("./other", import.meta.url)),\n};\n')
        unit = app / "test" / "unit"
        unit.mkdir(parents=True)
        (unit / "e.test.tsx").write_text('import { a } from "@src/a";\n')
        (unit / "f.test.ts").write_text('vi.mock("../../src/a.ts");\n')
        (unit / "g.test.ts").write_text('import { a } from "@other/a";\n')
        (app / "src" / "h.worker.test.ts").write_text('import { a } from "./a";\n')
        self.assertEqual(redteam.suite_for(app / "src" / "a.ts", self.repo)[0][-4:],
                         ["src/a.test.ts", "src/c.test.ts", "test/unit/e.test.tsx",
                          "test/unit/f.test.ts"])
        # With no sibling, an importer alone is enough to guard a file.
        (app / "src" / "b.test.ts").unlink(missing_ok=True)
        (unit / "b.test.ts").write_text('import { b } from "@src/b";\n')
        self.assertEqual(redteam.suite_for(app / "src" / "b.ts", self.repo)[0][-1:],
                         ["test/unit/b.test.ts"])
        # A suite that reaches the file through a module re-exporting it runs too
        # (payapps' cash-report.test.ts guards pay-dates.ts through `export {...} from
        # "./pay-dates"`: red team 2026-12-02 read 3 of its 5 caught mutants as escaped),
        # through a chain of re-exports, while a plain import of it is not followed.
        (app / "src" / "r.ts").write_text("export const r = 3 > 2;\n")
        (app / "src" / "r.test.ts").write_text('import "./r";\n')
        (app / "src" / "hub.ts").write_text('export {\n  r,\n} from "./r";\nexport const x = 1;\n')
        (app / "src" / "hub2.ts").write_text('export * from "./hub";\n')
        (app / "src" / "user.ts").write_text('import { r } from "./r";\nexport const u = r;\n')
        (unit / "hub.test.ts").write_text('import { r } from "@src/hub";\n')
        (unit / "hub2.test.ts").write_text('import * as h from "../../src/hub2.js";\n')
        (unit / "user.test.ts").write_text('import { u } from "@src/user";\n')
        self.assertEqual(redteam.suite_for(app / "src" / "r.ts", self.repo)[0][-3:],
                         ["src/r.test.ts", "test/unit/hub.test.ts", "test/unit/hub2.test.ts"])
        # A whole-tree scan reads each app's test files once (perf 2026-12-02: re-reading
        # them per source file cost 22 s); outside one, a new importer is seen at once.
        reads = []
        real = Path.read_text
        def counting(p, *a, **k):
            reads.append(p)
            return real(p, *a, **k)
        with mock.patch.object(Path, "read_text", counting), redteam._scan_cache():
            for name in ("a.ts", "b.ts", "a.ts"):
                redteam.suite_for(app / "src" / name, self.repo)
        tests_read = [p for p in reads if ".test." in p.name]
        self.assertEqual(len(tests_read), len(set(tests_read)))
        self.assertIsNone(redteam._SCAN_CACHE)
        (unit / "i.test.ts").write_text('import { b } from "@src/b";\n')
        self.assertEqual(redteam.suite_for(app / "src" / "b.ts", self.repo)[0][-2:],
                         ["test/unit/b.test.ts", "test/unit/i.test.ts"])

    def test_vitest_suite_reached_through_a_barrel_guards_the_file(self):
        # payapps' sov-import tests import from "." (index.ts re-exports schedule.ts);
        # before 2026-12-02 a campaign on schedule.ts never ran them.
        app = self.repo / "ventures" / "bet" / "apps" / "web"
        mod = app / "src" / "shared" / "imp"
        mod.mkdir(parents=True)
        (app / "package.json").write_text(json.dumps({"scripts": {"test": "vitest run"}}))
        (app / "vitest.unit.config.ts").write_text("export default {};\n")
        vitest = app / "node_modules" / ".bin" / "vitest"
        vitest.parent.mkdir(parents=True)
        vitest.write_text("#!/bin/sh\n")
        (mod / "schedule.ts").write_text("export const s = 1 > 0;\n")
        (mod / "lonely.ts").write_text("export const l = 1 > 0;\n")
        (mod / "index.ts").write_text('export { s } from "./schedule";\n')
        (mod / "dot.test.ts").write_text('import { s } from ".";\n')
        (mod / "named.test.ts").write_text('import { s } from "../imp";\n')
        # A barrel of the barrel counts too; a test of another directory's "." does not.
        (app / "src" / "shared" / "index.ts").write_text('export * from "./imp";\n')
        (app / "src" / "shared" / "outer.test.ts").write_text('import { s } from "./index";\n')
        other = app / "src" / "other"
        other.mkdir()
        (other / "index.ts").write_text("export const o = 1;\n")
        (other / "o.test.ts").write_text('import { o } from ".";\n')
        cmd, cwd = redteam.suite_for(mod / "schedule.ts", self.repo)
        self.assertEqual(cwd, app)
        self.assertEqual(sorted(cmd[4:]), ["src/shared/imp/dot.test.ts",
                                           "src/shared/imp/named.test.ts",
                                           "src/shared/outer.test.ts"])
        self.assertIsNone(redteam.suite_for(mod / "lonely.ts", self.repo))

    def test_worker_file_is_guarded_by_its_worker_suites_not_a_file_read_path(self):
        # payapps' attachments.test.ts reads src/worker/ through `new URL("../worker/")`;
        # that path resolved to the Worker entry (src/worker/index.ts, which imports
        # digest.ts), so a campaign on digest.ts ran that unrelated unit suite alone and
        # read 0 of 10 caught, while test/worker/digest.test.ts never ran (2026-12-06).
        app = self.repo / "ventures" / "bet" / "apps" / "web"
        svc = app / "src" / "worker" / "services"
        svc.mkdir(parents=True)
        (app / "package.json").write_text(json.dumps({"scripts": {"test": "vitest run"}}))
        (app / "vitest.unit.config.ts").write_text("export default {};\n")
        vitest = app / "node_modules" / ".bin" / "vitest"
        vitest.parent.mkdir(parents=True)
        vitest.write_text("#!/bin/sh\n")
        (app / "aliases.ts").write_text(
            'export const alias = {\n  "@worker": fileURLToPath(new URL("./src/worker", import.meta.url)),\n};\n')
        (svc / "digest.ts").write_text("export const d = 1 > 0;\n")
        (svc / "lonely.ts").write_text("export const l = 1 > 0;\n")
        (app / "src" / "worker" / "index.ts").write_text('import { d } from "./services/digest";\n')
        shared = app / "src" / "shared"
        shared.mkdir()
        (shared / "attachments.test.ts").write_text(
            'const dir = fileURLToPath(new URL("../worker/", import.meta.url));\n')
        # No worker config: nothing guards digest.ts (the file read is not an import).
        self.assertIsNone(redteam.suite_for(svc / "digest.ts", self.repo))
        (app / "vitest.worker.config.ts").write_text("export default {};\n")
        worker = app / "test" / "worker"
        worker.mkdir(parents=True)
        (worker / "digest.test.ts").write_text('import { d } from "@worker/services/digest";\n')
        (worker / "other.test.ts").write_text('import { x } from "@worker/services/other";\n')
        (svc / "digest.worker.test.ts").write_text('import { d } from "./digest";\n')
        self.assertEqual(redteam.suite_for(svc / "digest.ts", self.repo),
                         ([str(vitest), "run", "--config", "vitest.worker.config.ts",
                           "src/worker/services/digest.worker.test.ts",
                           "test/worker/digest.test.ts"], app))
        self.assertIsNone(redteam.suite_for(svc / "lonely.ts", self.repo))
        # A unit importer still wins: the faster unit config runs, worker suites do not.
        (svc / "digest.test.ts").write_text('import { d } from "./digest";\n')
        self.assertEqual(redteam.suite_for(svc / "digest.ts", self.repo)[0][2:],
                         ["--config", "vitest.unit.config.ts", "src/worker/services/digest.test.ts"])

    def test_typescript_declarations_are_not_mutated(self):
        ts = "export type N = Array<1>;\ninterface P { n: 1 }\nexport const g = (a: number) => a > 2;\n"
        self.assertEqual({s.line for s in redteam.sites(ts, "js")}, {3})

    def test_directory_suite_that_imports_the_file_guards_it(self):
        # platform/billing/server.mjs has no server.test.mjs; billing.test.mjs
        # imports it, and before 2026-11-25 no campaign could target it.
        pkg = self.repo / "platform" / "billing"
        pkg.mkdir(parents=True)
        (pkg / "server.mjs").write_text("export const x = 1;\n")
        (pkg / "unused.mjs").write_text("export const y = 2;\n")
        (pkg / "billing.test.mjs").write_text('import { x } from "./server.mjs";\n')
        cmd, cwd = redteam.suite_for(pkg / "server.mjs", self.repo)
        self.assertEqual(cmd, ["node", "--test", "platform/billing/billing.test.mjs"])
        self.assertEqual(cwd, self.repo)
        self.assertIsNone(redteam.suite_for(pkg / "unused.mjs", self.repo))
        # A sibling suite still wins over the directory one.
        (pkg / "server.test.mjs").write_text('import { x } from "./server.mjs";\n')
        cmd, _ = redteam.suite_for(pkg / "server.mjs", self.repo)
        self.assertEqual(cmd, ["node", "--test", "platform/billing/server.test.mjs"])

    def test_usage_counter_suite_includes_the_ci_contract(self):
        # A usage.mjs mutant that CI's usage_contract.mjs rejects is caught;
        # the venture suite alone used to read it as escaped (2026-11-15).
        (self.venture / "usage.mjs").write_text("export const x = 1;\n")
        cmd, _ = redteam.suite_for(self.venture / "usage.mjs", self.repo)
        self.assertEqual(cmd[0], "node")  # no contract in this repo: suite only
        ci = self.repo / "platform" / "ci"
        ci.mkdir(parents=True)
        (ci / "usage_contract.mjs").write_text("process.exit(1);\n")
        cmd, _ = redteam.suite_for(self.venture / "usage.mjs", self.repo)
        self.assertEqual(cmd[:2], ["sh", "-c"])
        self.assertIn("usage_contract.mjs", cmd[2])
        self.assertFalse(redteam.run_suite(cmd, self.repo)[0])  # contract red: caught
        cmd, _ = redteam.suite_for(self.target, self.repo)
        self.assertEqual(cmd[0], "node")  # other files: unchanged

    def test_targets_probe_times_each_suite_once(self):
        from unittest import mock
        import contextlib, io
        paths = [redteam.REPO / "a.py", redteam.REPO / "b.py"]
        times = iter([(True, 1.5)])
        out = io.StringIO()
        with mock.patch.object(redteam, "list_targets", return_value=paths), \
                mock.patch.object(redteam, "suite_for", return_value=(["x"], Path("."))), \
                mock.patch.object(redteam, "run_suite", side_effect=lambda *a: next(times)), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            redteam.main(["targets", "--probe", "9"])
        self.assertEqual(sorted(out.getvalue().split("\n")[:2]),
                         ["a.py\t1.5s", "b.py\t1.5s"])

    def test_targets_accepts_target_as_under(self):
        from unittest import mock
        import contextlib, io
        seen = {}
        def fake(under=None):
            seen["under"] = under
            return []
        with mock.patch.object(redteam, "list_targets", side_effect=fake), \
                mock.patch.object(redteam, "uninstalled_apps", return_value={}), \
                contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()):
            redteam.main(["targets", "--target", "prompts/redteam.py", "--probe", "9"])
        self.assertEqual(seen["under"], "prompts/redteam.py")

    def test_random_draw_skips_a_slow_suite(self):
        import contextlib, io
        pool = [Path("/r/slow.py"), Path("/r/fast.py")]
        secs = {"slow.py": 99.0, "fast.py": 1.0}
        with mock.patch.object(redteam, "REPO", Path("/r")), \
                mock.patch.object(redteam, "suite_for", side_effect=lambda p: ([p.name], Path("."))), \
                mock.patch.object(redteam, "run_suite", side_effect=lambda c, w, t: (True, secs[c[0]])), \
                contextlib.redirect_stderr(io.StringIO()):
            for seed in range(8):
                self.assertEqual(redteam.draw_fast_target(pool, seed, 20).name, "fast.py")
            self.assertIn(redteam.draw_fast_target(pool, 0, 0).name, {"slow.py", "fast.py"})

    def test_targets_under_a_directory(self):
        self.assertEqual(redteam.list_targets(self.repo, under="ventures/"), [self.target])
        self.assertEqual(redteam.list_targets(self.repo, under="platform"), [])

    def test_targets_under_a_single_file(self):
        # doc_friction 2026-11-25: --under <file> printed "(0 guarded files)"
        self.assertEqual(redteam.list_targets(self.repo, under="ventures/demo/calc.mjs"),
                         [self.target])
        # doc_friction 2026-11-25/26: a name prefix (ventures/x/salestax) printed 0
        self.assertEqual(redteam.list_targets(self.repo, under="ventures/demo/calc"),
                         [self.target])
        self.assertEqual(redteam.list_targets(self.repo, under="ventures/demo/zzz"), [])

    def test_campaign_catches_escapes_restores_then_rerun_proves_the_guard(self):
        camp = redteam.campaign(self.target, 10, seed=1, repo=self.repo)
        self.assertEqual(self.target.read_text(), CALC)
        caught = {(m["line"], m["operator"]): m["caught"] for m in camp["mutants"]}
        self.assertEqual(caught, {(3, "minus-to-plus"): True, (5, "gt-to-ge"): False,
                                  (5, "const-plus-one"): False})
        self.assertAlmostEqual(
            redteam.tally([{"redteam": {"campaigns": [camp]}}])["catch_rate"], 0.333)

        record = self.repo / "run.json"
        record.write_text(json.dumps({"redteam": None}))
        redteam.add_to_record(record, camp)
        with (self.venture / "calc.test.mjs").open("a") as fh:
            fh.write(HIGH_TEST)
        rec = redteam.rerun(record, repo=self.repo)
        escaped = [m for m in rec["redteam"]["campaigns"][0]["mutants"] if not m["caught"]]
        self.assertEqual([m["caught_after_fix"] for m in escaped], [True, True])
        self.assertEqual(redteam.tally([rec])["catch_rate_after_fix"], 1.0)
        self.assertEqual(self.target.read_text(), CALC)

    def test_rerun_on_a_red_suite_proves_nothing(self):
        # A suite red without the mutant (a still-failing new test, an unrelated
        # break) fails for every mutant too, so it used to mark every gap
        # caught_after_fix: true (red team 2026-11-10).
        camp = redteam.campaign(self.target, 10, seed=1, repo=self.repo)
        record = self.repo / "run.json"
        record.write_text(json.dumps({"redteam": None}))
        redteam.add_to_record(record, camp)
        with (self.venture / "calc.test.mjs").open("a") as fh:
            fh.write("test('always red', () => { throw new Error('x'); });\n")
        rec = redteam.rerun(record, repo=self.repo)
        escaped = [m for m in rec["redteam"]["campaigns"][0]["mutants"] if not m["caught"]]
        self.assertEqual([m["caught_after_fix"] for m in escaped], [None, None])
        self.assertTrue(all("red without the mutant" in m["note"] for m in escaped))
        self.assertEqual(self.target.read_text(), CALC)

    def test_rerun_follows_a_reindented_line(self):
        # doc_friction 2026-11-25/26: a fix that wrapped the mutated line in a
        # block re-indented it, and rerun said "line changed; triage by hand".
        camp = redteam.campaign(self.target, 10, seed=1, repo=self.repo)
        record = self.repo / "run.json"
        record.write_text(json.dumps({"redteam": None}))
        redteam.add_to_record(record, camp)
        with (self.venture / "calc.test.mjs").open("a") as fh:
            fh.write(HIGH_TEST)
        line = "export const isLarge = (n) => n > 100;"

        def escaped_after(source):
            self.target.write_text(source)
            rec = redteam.rerun(record, repo=self.repo)
            self.assertEqual(self.target.read_text(), source)
            return [m for m in rec["redteam"]["campaigns"][0]["mutants"] if not m["caught"]]

        # Same text, new indentation, one line further down: found and run there.
        escaped = escaped_after(CALC.replace(line, "// moved\n    " + line))
        self.assertEqual([m["caught_after_fix"] for m in escaped], [True, True])
        self.assertTrue(all(m["note"] == "[rerun: re-indented line found at 6]" for m in escaped))
        # Rewritten text: still left for hand triage.
        escaped = escaped_after(CALC.replace(line, "  " + line.replace("n > 100", "n>100")))
        self.assertEqual([m["caught_after_fix"] for m in escaped], [None, None])
        self.assertTrue(all(m["note"] == "[rerun: line changed; triage by hand]" for m in escaped))
        # Two re-indented copies: ambiguous, so not guessed.
        escaped = escaped_after(CALC.replace(line, "  " + line + "\nconst copy = `\n    " + line + "\n`;"))
        self.assertEqual([m["caught_after_fix"] for m in escaped], [None, None])
        self.assertTrue(all("2 lines match it ignoring indentation" in m["note"] for m in escaped), [m["note"] for m in escaped])

    def test_rerun_tags_do_not_pile_up(self):
        # doc_friction 2026-11-26: two reruns on a red suite doubled every escaped
        # mutant's note; a rerun that then runs the mutant drops the stale tag.
        camp = redteam.campaign(self.target, 10, seed=1, repo=self.repo)
        for m in camp["mutants"]:
            m["note"] = "blue team: boundary"
        record = self.repo / "run.json"
        record.write_text(json.dumps({"redteam": None}))
        redteam.add_to_record(record, camp)
        test_file = self.venture / "calc.test.mjs"
        green = test_file.read_text()
        test_file.write_text(green + "test('always red', () => { throw new Error('x'); });\n")
        redteam.rerun(record, repo=self.repo)
        rec = redteam.rerun(record, repo=self.repo)
        escaped = [m for m in rec["redteam"]["campaigns"][0]["mutants"] if not m["caught"]]
        self.assertEqual([m["note"].count("[rerun:") for m in escaped], [1, 1])
        self.assertTrue(all(m["note"].startswith("blue team: boundary [rerun:") for m in escaped))
        test_file.write_text(green + HIGH_TEST)
        rec = redteam.rerun(record, repo=self.repo)
        escaped = [m for m in rec["redteam"]["campaigns"][0]["mutants"] if not m["caught"]]
        self.assertEqual([m["note"] for m in escaped], ["blue team: boundary"] * 2)
        self.assertEqual([m["caught_after_fix"] for m in escaped], [True, True])

    def test_timeout_kills_the_suites_children_too(self):
        # A looping mutant's per-file child outlived `node --test` when only the
        # parent was killed (red team 2026-11-14): the whole group must go.
        import os, signal
        pidfile = self.repo / "child.pid"
        cmd = ["sh", "-c", f"sh -c 'echo $$ > {pidfile}; while :; do sleep 1; done' & wait"]
        passed, _ = redteam.run_suite(cmd, self.repo, timeout=1)
        self.assertFalse(passed)
        child = int(pidfile.read_text())
        deadline = time.monotonic() + 2  # SIGKILL lands at once; a fixed 0.5 s sleep only waited
        while _running(child) and time.monotonic() < deadline:
            time.sleep(0.02)
        self.assertFalse(_running(child))

    def test_a_hard_kill_mid_mutant_is_recovered(self):
        # Simulate SIGKILL: the mutant is on disk and no `finally` ran.
        original = self.target.read_bytes()
        site = redteam.sites(CALC, "js")[0]
        redteam._mutate(self.target, original, redteam.apply(CALC, site), self.repo)
        self.assertNotEqual(self.target.read_text(), CALC)
        self.assertEqual(redteam.recover(self.repo), ["ventures/demo/calc.mjs"])
        self.assertEqual(self.target.read_text(), CALC)
        self.assertEqual(redteam.recover(self.repo), [])

    def test_unrecorded_campaign_is_saved_and_attachable(self):
        camp = redteam.campaign(self.target, 3, seed=7, repo=self.repo)
        saved = redteam.save_campaign(camp, repo=self.repo)
        self.assertEqual(saved.name, "campaign-7.json")
        record = self.repo / "run.json"
        record.write_text(json.dumps({"redteam": None}))
        self.assertEqual(redteam.attach(saved, record), 1)
        self.assertEqual(json.loads(record.read_text())["redteam"]["campaigns"][0]["seed"], 7)
        rec = redteam.rerun(saved, repo=self.repo)  # rerun takes the saved file too
        self.assertIn("campaigns", rec["redteam"])
        self.assertFalse(any((self.repo / ".redteam" / "backup").iterdir()))

    def _branch(self, text):
        git = ["git", "-c", "user.email=t@t", "-c", "user.name=t"]
        subprocess.run(git + ["branch", "-q", "base"], cwd=self.repo, check=True)
        self.target.write_text(text)
        (self.venture / "notes.md").write_text("x = 1 + 2\n")  # not code: never a target
        subprocess.run(git + ["commit", "-qam", "branch work"], cwd=self.repo, check=True)
        subprocess.run(git + ["add", "."], cwd=self.repo, check=True)
        subprocess.run(git + ["commit", "-qm", "notes"], cwd=self.repo, check=True)

    def test_changed_mutates_only_the_lines_the_branch_added(self):
        # P133: the branch adds `isSmall`; old `net` and `isLarge` are not its work.
        self._branch(CALC + "export const isSmall = (n) => n < 10;\n")
        found = redteam.changed_targets(self.repo, base="base")
        self.assertEqual([(p, sorted(l)) for p, l in found], [(self.target, [7])])
        camp = redteam.campaign(self.target, 10, seed=1, repo=self.repo, lines=found[0][1])
        self.assertEqual({m["line"] for m in camp["mutants"]}, {7})
        self.assertFalse(any(m["caught"] for m in camp["mutants"]))  # no test reaches isSmall
        self.assertEqual(camp["lines"], "added by this branch")
        self.assertEqual(self.target.read_text(), CALC + "export const isSmall = (n) => n < 10;\n")

    def test_changed_skips_files_with_no_mutable_added_line(self):
        self._branch(CALC + "// a comment only\n")
        self.assertEqual(redteam.changed_targets(self.repo, base="base"), [])
        with self.assertRaisesRegex(SystemExit, "no merge base"):
            redteam.changed_targets(self.repo, base="no-such-ref")

    def test_campaign_without_record_prints_its_summary(self):
        camp = {"target": "x.mjs", "seed": 3, "mutants": [
            {"file": "x.mjs", "line": 1, "operator": "gt-to-ge", "caught": False,
             "before": "a > b", "after": "a >= b"}]}
        saved = redteam.REPO / ".redteam" / "campaign-3.json"
        err = io.StringIO()
        with mock.patch.object(redteam, "campaign", return_value=camp), \
                mock.patch.object(redteam, "save_campaign", return_value=saved), \
                mock.patch.object(redteam, "recover", return_value=[]), \
                mock.patch("sys.stdout", io.StringIO()), mock.patch("sys.stderr", err):
            self.assertEqual(redteam.main(["campaign", "--target", "prompts/redteam.py"]), 0)
        self.assertIn("ESCAPED x.mjs:1 gt-to-ge", err.getvalue())

    def test_red_baseline_and_dirty_file_are_refused(self):
        self.target.write_text(CALC + "\n")
        with self.assertRaisesRegex(SystemExit, "uncommitted"):
            redteam.campaign(self.target, 2, seed=1, repo=self.repo)
        self.target.write_text(CALC)
        (self.venture / "calc.test.mjs").write_text(CALC_TEST.replace("7);", "8);"))
        with self.assertRaisesRegex(SystemExit, "baseline is red"):
            redteam.campaign(self.target, 2, seed=1, repo=self.repo)

    def test_baseline_records_skipped_tests(self):
        camp = redteam.campaign(self.target, 1, seed=1, repo=self.repo)
        self.assertEqual(camp["baseline_skipped"], 0)
        (self.venture / "calc.test.mjs").write_text(
            CALC_TEST + 'test("needs a dep", { skip: "npm i x" }, () => {});\n')
        camp = redteam.campaign(self.target, 1, seed=1, repo=self.repo)
        self.assertEqual(camp["baseline_skipped"], 1)

    def test_skipped_tests_reads_each_runner(self):
        self.assertEqual(redteam.skipped_tests("# pass 5\n# fail 0\n# skipped 3\n"), 3)
        self.assertEqual(redteam.skipped_tests("\u2139 pass 5\n\u2139 skipped 2\n"), 2)
        self.assertEqual(redteam.skipped_tests("== 12 passed, 2 skipped in 0.4s =="), 2)
        self.assertEqual(redteam.skipped_tests("Ran 9 tests\n\nOK (skipped=4)"), 4)
        self.assertEqual(redteam.skipped_tests("# pass 5\n# skipped 0\n"), 0)
        self.assertEqual(redteam.skipped_tests("ok 1 - a skipped-looking name"), 0)

    def test_slow_baseline_is_a_timeout_not_a_defect(self):
        with self.assertRaisesRegex(SystemExit, "baseline timed out"):
            with mock.patch.object(redteam, "run_suite", return_value=(False, 5.0)):
                redteam.campaign(self.target, 2, seed=1, repo=self.repo, timeout=5)


class RerunPendingTest(unittest.TestCase):
    def test_lists_unsettled_escapes_with_their_reason(self):
        mutants = [
            {"file": "a.py", "line": 3, "operator": "flip", "caught": True, "note": ""},
            {"file": "b.py", "line": 4, "operator": "flip", "caught": False,
             "triage": "equivalent", "caught_after_fix": None, "note": ""},
            {"file": "c.py", "line": 5, "operator": "neg", "caught": False,
             "caught_after_fix": True, "note": ""},
            {"file": "d.py", "line": 6, "operator": "neg", "caught": False,
             "caught_after_fix": None, "note": "gap [rerun: line changed; triage by hand]"},
            {"file": "e.py", "line": 7, "operator": "off", "caught": False,
             "caught_after_fix": None, "note": ""},
        ]
        rows = redteam.rerun_pending({"redteam": {"campaigns": [{"mutants": mutants}]}})
        self.assertEqual(rows, ["d.py:6 neg: line changed; triage by hand",
                                "e.py:7 off: not re-run"])

    def test_no_redteam_block(self):
        self.assertEqual(redteam.rerun_pending({}), [])


class FreshTest(unittest.TestCase):
    def test_mutated_before_reads_campaign_targets_and_skips_bad_records(self):
        with tempfile.TemporaryDirectory() as tmp:
            runs = Path(tmp)
            (runs / "a.json").write_text(json.dumps({"redteam": {"campaigns": [
                {"target": "ventures/x/a.mjs"}, {"target": 3}, "junk"]}}))
            (runs / "b.json").write_text(json.dumps({"redteam": None, "track": "redteam"}))
            (runs / "c.json").write_text(json.dumps({"redteam": {"campaigns": None}}))
            (runs / "d.json").write_text("{not json")
            (runs / "e.json").write_text(json.dumps([1, 2]))
            self.assertEqual(redteam.mutated_before(runs), {"ventures/x/a.mjs"})

    def test_drop_mutated_keeps_only_unseen_files(self):
        repo = Path("/r")
        files = [repo / "ventures/x/a.mjs", repo / "ventures/x/b.mjs"]
        self.assertEqual(redteam.drop_mutated(files, {"ventures/x/a.mjs"}, repo),
                         [repo / "ventures/x/b.mjs"])


class RecordPathTest(unittest.TestCase):
    def test_missing_record_fails_before_the_campaign_runs(self):
        with mock.patch.object(redteam, "campaign") as camp:
            with self.assertRaises(SystemExit) as cm:
                redteam.main(["campaign", "--target", "x.py", "--record", "/nonexistent/run.json"])
        self.assertIn("no such run record", str(cm.exception))
        camp.assert_not_called()


class TallyTest(unittest.TestCase):
    def test_never_measured_is_not_zero(self):
        t = redteam.tally([{"track": "ventures"}])
        self.assertEqual((t["redteam_runs"], t["catch_rate"]), (0, None))


class CampaignSummaryTest(unittest.TestCase):
    CAMP = {"target": "a.py", "mutants": [
        {"file": "a.py", "line": 3, "operator": "flip", "before": "x < 1", "after": "x >= 1", "caught": True},
        {"file": "a.py", "line": 9, "operator": "neg", "before": "return y", "after": "return -y",
         "caught": False, "triage": None},
    ]}

    def test_labels_the_campaign_and_lists_each_escape(self):
        lines = redteam.campaign_summary(self.CAMP)
        self.assertEqual(lines[0], "this campaign (a.py): 2 seeded, 1 caught, 1 escaped, catch rate 50%")
        self.assertEqual(lines[1], "  ESCAPED a.py:9 neg: return y  ->  return -y")
        self.assertEqual(len(lines), 2)

    def test_record_total_is_labelled_and_counts_earlier_campaigns(self):
        earlier = {"target": "b.py", "mutants": [{"file": "b.py", "line": 1, "caught": True}] * 2}
        rec = {"redteam": {"campaigns": [earlier, self.CAMP]}}
        last = redteam.campaign_summary(self.CAMP, rec)[-1]
        self.assertEqual(last, "whole record (2 campaign(s)): 4 seeded, 3 caught, 1 escaped, "
                               "1 untriaged, catch rate 75%")


class OpenDefects(unittest.TestCase):
    def test_lists_only_unpatched_real_defects_oldest_first(self):
        recs = [
            ("b.json", {"redteam": {"campaigns": [], "real_defects": [
                {"file": "x.mjs", "issue": "fixed", "patched": True},
                {"file": "y.mjs", "issue": "still wrong", "patched": False}]}}),
            ("a.json", {"redteam": {"campaigns": [], "real_defects": [
                {"file": "z.py", "issue": "later fixed", "patched": True, "patched_in": "pr"},
                {"file": "w.py", "issue": "open too"}]}}),
            ("c.json", {"track": "ventures"}),
        ]
        found = redteam.open_defects(recs)
        self.assertEqual([(d["record"], d["index"], d["file"]) for d in found],
                         [("a.json", 1, "w.py"), ("b.json", 1, "y.mjs")])

    def test_blocked_entries_listed_apart(self):
        recs = [("a.json", {"redteam": {"campaigns": [], "real_defects": [
            {"file": "x.mjs", "issue": "needs data", "blocked": "a help-center eval set"},
            {"file": "y.mjs", "issue": "workable", "blocked": "  "},
            {"file": "z.mjs", "issue": "done", "patched": True, "blocked": "old"}]}})]
        self.assertEqual([d["file"] for d in redteam.open_defects(recs)], ["y.mjs"])
        parked = redteam.open_defects(recs, blocked=True)
        self.assertEqual([(d["file"], d["blocked"]) for d in parked],
                         [("x.mjs", "a help-center eval set")])


class SiblingCopiesTest(unittest.TestCase):
    def test_names_other_ventures_copies(self):
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            for v in ("a", "b", "c"):
                f = repo / "ventures" / v / "packages" / "billing" / "src" / "grace.ts"
                f.parent.mkdir(parents=True)
                f.write_text("x")
            (repo / "ventures" / "d" / "packages" / "billing" / "src").mkdir(parents=True)
            target = repo / "ventures" / "a" / "packages" / "billing" / "src" / "grace.ts"
            sibs = redteam.sibling_copies(target, repo)
            self.assertEqual([s.relative_to(repo).parts[1] for s in sibs], ["b", "c"])
            note = redteam.sibling_note(target, repo)
            self.assertIn("2 sibling copies (b, c)", note)
            self.assertIn("check_billing_copies.py", note)

    def test_app_file_has_none(self):
        with tempfile.TemporaryDirectory() as d:
            repo = Path(d)
            f = repo / "ventures" / "a" / "apps" / "x" / "src" / "m.ts"
            f.parent.mkdir(parents=True)
            f.write_text("x")
            self.assertEqual(redteam.sibling_copies(f, repo), [])
            self.assertIsNone(redteam.sibling_note(f, repo))


if __name__ == "__main__":
    unittest.main()
