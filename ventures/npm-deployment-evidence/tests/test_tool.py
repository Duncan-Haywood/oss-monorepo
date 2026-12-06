import json
import io
import sys
import unittest
from contextlib import redirect_stderr, redirect_stdout
from pathlib import Path
from tempfile import TemporaryDirectory

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from npm_deployment_evidence import build_report, main


class DeploymentEvidenceTests(unittest.TestCase):
    def fixture(self, root: Path) -> Path:
        path = root / "package-lock.json"
        path.write_text(json.dumps({
            "lockfileVersion": 3,
            "packages": {
                "": {"dependencies": {"runtime-lib": "^1.0.0"}},
                "node_modules/runtime-lib": {"version": "1.2.0"},
                "node_modules/build-tool": {"version": "2.0.0", "dev": True},
                "node_modules/nested-build/node_modules/nested-lib": {"version": "3.0.0", "dev": True},
            },
        }))
        return path

    def test_classifies_direct_and_dev_only_components(self):
        with TemporaryDirectory() as directory:
            report = build_report(self.fixture(Path(directory)))
        surfaces = {row["name"]: row["surface"] for row in report["components"]}
        self.assertEqual(surfaces, {"build-tool": "build-only", "nested-lib": "build-only", "runtime-lib": "production"})
        self.assertEqual(report["counts"], {"build-only": 2, "production": 1})

    def test_names_yarn_lock_instead_of_json_parse_error(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "yarn.lock"
            path.write_text("# yarn lockfile v1\n\nlodash@^4.0.0:\n  version \"4.17.21\"\n", encoding="utf-8")
            with self.assertRaises(ValueError) as raised:
                build_report(path)
        message = str(raised.exception)
        self.assertIn("yarn.lock", message)
        self.assertIn("package-lock.json", message)
        self.assertNotIn("Expecting value", message)

    def test_cli_rejects_non_object_json_without_report_or_usage(self):
        for value in (None, [], ["package"], "package", 3, True):
            with self.subTest(value=value), TemporaryDirectory() as directory:
                root = Path(directory)
                lockfile = root / "package-lock.json"
                lockfile.write_text(json.dumps(value), encoding="utf-8")
                output = root / "report.json"
                usage = root / "usage.json"
                stderr, stdout = io.StringIO(), io.StringIO()
                with redirect_stderr(stderr), redirect_stdout(stdout):
                    with self.assertRaises(SystemExit) as raised:
                        main([str(lockfile), "--output", str(output), "--usage-file", str(usage)])
                self.assertEqual(raised.exception.code, 2)
                self.assertIn("package-lock.json v2 or v3 with a packages map is required", stderr.getvalue())
                self.assertNotIn("Traceback", stderr.getvalue())
                self.assertEqual(stdout.getvalue(), "")
                self.assertFalse(output.exists())
                self.assertFalse(usage.exists())

    def test_names_pnpm_lock_from_filename_and_content(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "pnpm-lock.yaml"
            path.write_text(
                "lockfileVersion: 5.4\n\nimporters:\n  .\n    dependencies:\n      lodash: 4.17.21\n",
                encoding="utf-8",
            )
            with self.assertRaises(ValueError) as raised:
                build_report(path)
        self.assertIn("pnpm-lock.yaml", str(raised.exception))

    def test_writes_json_and_counts_only_an_aggregate_event(self):
        with TemporaryDirectory() as directory:
            root = Path(directory)
            lockfile = self.fixture(root)
            usage = root / "usage.json"
            output = root / "report.json"
            self.assertEqual(main([str(lockfile), "--format", "json", "--output", str(output), "--usage-file", str(usage)]), 0)
            self.assertEqual(json.loads(usage.read_text()), {"report_generated": 1})
            self.assertEqual(json.loads(output.read_text())["component_count"], 3)

    def test_cli_prints_yarn_message_instead_of_traceback(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "yarn.lock"
            path.write_text("# yarn lockfile v1\n\nfoo@1.0.0:\n  version \"1.0.0\"\n", encoding="utf-8")
            with self.assertRaises(SystemExit) as raised:
                main([str(path)])
        self.assertEqual(raised.exception.code, 2)


    # Quality round 154 (portfolio/quality/audits/2026-12-05-npm-deployment-evidence.json):
    # two Python mutants survived and no test compared the two engines.
    PARITY_LOCKFILES = {
        "mixed": {"lockfileVersion": 3, "packages": {
            "": {"dependencies": {"app-lib": "^1"}, "devDependencies": {"old": "^1"}},
            "node_modules/app-lib": {"version": "1.0.0"},
            "node_modules/minimist": {"version": "1.2.8"},
            "node_modules/old": {"version": "1.0.0", "dev": True},
            "node_modules/old/node_modules/minimist": {"version": "0.0.8", "dev": True},
            "node_modules/jest": {"version": "29.0.0", "dev": True},
        }},
        "declared-dev": {"lockfileVersion": 2, "packages": {
            "": {"dependencies": {"left": "^1"}},
            "node_modules/left": {"version": "1.0.0", "dev": True},
        }},
        "null-root": {"lockfileVersion": 3, "packages": {"": None, "node_modules/q": {"version": "1.0.0", "dev": True}}},
        "list-deps": {"lockfileVersion": 3, "packages": {
            "": {"dependencies": ["a"]}, "node_modules/a": {"version": "1.0.0", "dev": True}}},
    }

    def test_mixed_locations_and_declared_dev_package_are_production(self):
        with TemporaryDirectory() as directory:
            surfaces = {}
            for key in ("mixed", "declared-dev"):
                path = Path(directory) / f"{key}.json"
                path.write_text(json.dumps(self.PARITY_LOCKFILES[key]))
                surfaces.update({row["name"]: row["surface"] for row in build_report(path)["components"]})
        self.assertEqual(surfaces["minimist"], "production")
        self.assertEqual(surfaces["jest"], "build-only")
        self.assertEqual(surfaces["left"], "production")

    def test_malformed_root_entry_is_read_as_no_declared_dependencies(self):
        with TemporaryDirectory() as directory:
            for key in ("null-root", "list-deps"):
                path = Path(directory) / f"{key}.json"
                path.write_text(json.dumps(self.PARITY_LOCKFILES[key]))
                rows = build_report(path)["components"]
                self.assertEqual([row["surface"] for row in rows], ["build-only"], key)

    def test_python_and_browser_engines_agree(self):
        import shutil
        import subprocess
        if not shutil.which("node"):
            self.skipTest("node not installed")
        script = (
            "const E=require(process.argv[1]);const fs=require('fs');"
            "const r=E.buildReport(fs.readFileSync(process.argv[2],'utf8'),'x');"
            "console.log(JSON.stringify(r.components.map(c=>[c.name,c.surface])))"
        )
        engine = str(Path(__file__).resolve().parents[1] / "evidence.js")
        with TemporaryDirectory() as directory:
            for key, lock in self.PARITY_LOCKFILES.items():
                path = Path(directory) / f"{key}.json"
                path.write_text(json.dumps(lock))
                js = json.loads(subprocess.run(["node", "-e", script, engine, str(path)],
                                               check=True, capture_output=True, text=True).stdout)
                py = [[row["name"], row["surface"]] for row in build_report(path)["components"]]
                self.assertEqual(sorted(py), sorted(js), key)

    def test_limitations_do_not_promise_absence_from_the_deployment(self):
        from npm_deployment_evidence import LIMITATIONS
        text = " ".join(LIMITATIONS)
        self.assertNotIn("absent from the deployed", text)
        self.assertNotIn("Source scanning", text)
        self.assertIn("--omit=dev", text)


if __name__ == "__main__":
    unittest.main()
