import json
import tempfile
import unittest
from pathlib import Path

import audit

BAD = """on:
  pull_request_target:
permissions: write-all
jobs:
  b:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
        with:
          ref: ${{ github.event.pull_request.head.sha }}
      - run: echo "${{ github.event.pull_request.title }}"
"""

GOOD = """on: push
permissions:
  contents: read
jobs:
  b:
    runs-on: ubuntu-latest
    timeout-minutes: 10
    steps:
      - uses: actions/checkout@93cb6efe18208431cddfb8368fd83d5badbf9bfd # v5
        with:
          persist-credentials: false
      - run: echo hi
"""


def repo(text):
    d = tempfile.TemporaryDirectory()
    wf = Path(d.name) / ".github" / "workflows"
    wf.mkdir(parents=True)
    (wf / "ci.yml").write_text(text)
    return d


class AuditTests(unittest.TestCase):
    def test_all_checkers_are_vendored(self):
        for name, _, _ in audit.CHECKS:
            self.assertTrue((audit.CHECKS_DIR / f"{name}.py").exists(), name)

    def test_bad_workflow_has_high_findings_sorted_first(self):
        with repo(BAD) as d:
            findings, errors = audit.audit(d)
        self.assertEqual(errors, [])
        rules = {f["rule"] for f in findings}
        self.assertTrue({"pwn-request-checkout", "script-injection", "write-all"} <= rules)
        self.assertEqual(findings[0]["severity"], "high")
        ranks = [audit.RANK[f["severity"]] for f in findings]
        self.assertEqual(ranks, sorted(ranks, reverse=True))
        self.assertTrue(all(f["file"] == ".github/workflows/ci.yml" for f in findings))

    def test_parallel_checks_match_a_serial_run(self):
        # audit() runs the checks concurrently; pin it against the plain loop.
        with repo(BAD + "\n# second line\n") as d:
            findings, errors = audit.audit(d)
            serial, serial_errors = [], []
            for name, field, sev in audit.CHECKS:
                raw, err = audit.run_check(name, d)
                if err:
                    serial_errors.append(err)
                else:
                    serial.extend(audit.normalise(name, field, sev, raw, d))
        seen, expected = set(), []
        for f in serial:
            key = (f["file"], f["line"], f["rule"], f["scope"])
            if key not in seen:
                seen.add(key)
                expected.append(f)
        expected.sort(key=lambda f: (-audit.RANK[f["severity"]], f["file"], f["line"], f["rule"]))
        self.assertEqual((findings, errors), (expected, serial_errors))

    def test_clean_workflow_is_clean(self):
        with repo(GOOD) as d:
            findings, errors = audit.audit(d)
        self.assertEqual((findings, errors), ([], []))

    def test_unpinned_refs_are_graded_by_owner(self):
        wf = """on: push
permissions:
  contents: read
jobs:
  b:
    runs-on: ubuntu-latest
    timeout-minutes: 5
    steps:
      - uses: actions/checkout@v4
        with:
          persist-credentials: false
      - uses: "tj-actions/changed-files@v45"
      - uses: ./local-action
      - uses: ok/pinned@0123456789abcdef0123456789abcdef01234567 # v1
      - uses: docker://alpine:3.20
      - uses: org/repo/.github/workflows/x.yml@main
"""
        with repo(wf) as d:
            findings, errors = audit.audit(d)
        self.assertEqual(errors, [])
        got = sorted((f["rule"], f["line"]) for f in findings)
        self.assertEqual(got, [
            ("unpinned-docker-action", 15),
            ("unpinned-first-party-action", 9),
            ("unpinned-third-party-action", 12),
            ("unpinned-third-party-action", 16),
        ])
        sev = {f["rule"]: f["severity"] for f in findings}
        self.assertEqual(sev["unpinned-third-party-action"], "medium")
        self.assertEqual(sev["unpinned-first-party-action"], "low")

    def test_no_workflows_dir_is_clean(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(audit.audit(d), ([], []))

    def test_fail_on_threshold(self):
        with repo(BAD) as d:
            findings, _ = audit.audit(d)
        self.assertTrue(audit.should_fail(findings, "high"))
        self.assertTrue(audit.should_fail(findings, "low"))
        self.assertFalse(audit.should_fail(findings, "none"))
        low_only = [f for f in findings if f["severity"] == "low"]
        self.assertFalse(audit.should_fail(low_only, "medium"))

    def test_cli_exit_codes_and_formats(self):
        with repo(BAD) as d:
            self.assertEqual(audit.main([d, "--format", "json"]), 0)
            self.assertEqual(audit.main([d, "--fail-on", "high", "--output", str(Path(d) / "o.txt")]), 2)
            sarif = json.loads(audit.render_sarif(audit.audit(d)[0]))
        self.assertEqual(sarif["version"], "2.1.0")
        res = sarif["runs"][0]["results"]
        self.assertTrue(res and all(r["locations"][0]["physicalLocation"]["region"]["startLine"] >= 1 for r in res))
        self.assertEqual(audit.main(["/nonexistent-dir-xyz"]), 1)

    def test_every_risk_a_check_reports_has_a_severity(self):
        # Quality audit 2026-11-13: three rule names the bundled checks emit
        # (artifact-executed-after-untrusted-download, checkout-persists-
        # credentials-with-upload, shut-down-version) were missing from the
        # map, so the findings were silently dropped as "informational".
        import importlib.util
        for name, _, sev in audit.CHECKS:
            spec = importlib.util.spec_from_file_location(f"chk_{name.replace('-', '_')}", audit.CHECKS_DIR / f"{name}.py")
            mod = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(mod)
            missing = set(getattr(mod, "RISK_CLASSIFICATIONS", set())) - set(sev)
            self.assertEqual(missing, set(), name)

    def test_sarif_help_link_points_at_the_served_page(self):
        with repo(BAD) as d:
            doc = json.loads(audit.render_sarif(audit.audit(d)[0]))
        for rule in doc["runs"][0]["tool"]["driver"]["rules"]:
            self.assertTrue(rule["helpUri"].startswith("https://marisstella.app/"), rule["helpUri"])

    def test_fingerprint_separates_scopes_and_sarif_is_two_space_indented(self):
        base = {"file": "a.yml", "rule": "r", "scope": None}
        scoped = dict(base, scope="job-b")
        other = dict(base, scope="job-c")
        fps = {audit.fingerprint(f, "x") for f in (base, scoped, other)}
        self.assertEqual(len(fps), 3)
        with repo(BAD) as d:
            text = audit.render_sarif(audit.audit(d)[0])
        self.assertTrue(text.startswith('{\n  "$schema"'))

    def test_cross_file_finding_names_each_file_once_and_sarif_points_at_one(self):
        d = tempfile.TemporaryDirectory()
        wf = Path(d.name) / ".github" / "workflows"
        wf.mkdir(parents=True)
        for name in ("a.yml", "b.yml"):
            (wf / name).write_text(
                "on: push\npermissions:\n  contents: read\nconcurrency:\n  group: %s\n"
                "jobs:\n  deploy:\n    runs-on: ubuntu-latest\n    timeout-minutes: 5\n"
                "    environment: production\n    steps:\n      - run: echo ship\n" % name)
        findings, _ = audit.audit(Path(d.name))
        split = [f for f in findings if f["rule"] == "split-concurrency-group"]
        self.assertEqual([f["file"] for f in split], [".github/workflows/a.yml, .github/workflows/b.yml"])
        sarif = json.loads(audit.render_sarif(split))
        self.assertEqual(sarif["runs"][0]["results"][0]["locations"][0]["physicalLocation"]
                         ["artifactLocation"]["uri"], ".github/workflows/a.yml")

    def test_deploy_without_concurrency_is_flagged(self):
        d = repo("on: push\npermissions:\n  contents: read\njobs:\n  deploy:\n    runs-on: ubuntu-latest\n    timeout-minutes: 5\n    steps:\n      - run: echo ship\n")
        findings, errors = audit.audit(Path(d.name))
        self.assertEqual(errors, [])
        hits = [f for f in findings if f["check"] == "deploy-concurrency"]
        self.assertEqual([h["rule"] for h in hits], ["no-concurrency"])
        self.assertEqual(hits[0]["scope"], "deploy")
        self.assertTrue(hits[0]["fix"])

    def test_markdown_escapes_pipes_and_carries_disclaimer(self):
        md = audit.render_markdown([{"severity": "low", "file": "a", "line": 1, "rule": "r",
                                     "detail": "x|y", "fix": "z", "check": "c", "scope": None}], [])
        self.assertIn("x\\|y", md)
        self.assertIn("not a security audit", md)

    def test_inline_ignore_silences_by_rule_or_wholesale(self):
        with repo(BAD) as d:
            all_f, _ = audit.audit(d)
            inj = next(f for f in all_f if f["rule"] == "script-injection")
            p = Path(d) / inj["file"]
            lines = p.read_text().splitlines()
            lines[inj["line"] - 1] += "  # workflow-audit: ignore[script-injection]"
            p.write_text("\n".join(lines) + "\n")
            kept, n_inline, n_base = audit.suppress(audit.audit(d)[0], d)
        self.assertEqual((n_inline, n_base), (1, 0))
        self.assertNotIn("script-injection", {f["rule"] for f in kept})
        self.assertIn("pwn-request-checkout", {f["rule"] for f in kept})

    def test_inline_ignore_for_another_rule_does_not_silence(self):
        with repo(BAD) as d:
            f0 = next(f for f in audit.audit(d)[0] if f["rule"] == "script-injection")
            p = Path(d) / f0["file"]
            lines = p.read_text().splitlines()
            lines[f0["line"] - 1] += "  # workflow-audit: ignore[write-all]"
            p.write_text("\n".join(lines) + "\n")
            kept, n_inline, _ = audit.suppress(audit.audit(d)[0], d)
        self.assertEqual(n_inline, 0)
        self.assertIn("script-injection", {f["rule"] for f in kept})

    def test_baseline_hides_old_findings_survives_line_shifts_and_shows_new_ones(self):
        with repo(BAD) as d:
            base = str(Path(d) / "base.json")
            self.assertEqual(audit.main([d, "--write-baseline", base]), 0)
            # Everything accepted: gate passes.
            self.assertEqual(audit.main([d, "--baseline", base, "--fail-on", "low"]), 0)
            # Shift every line down: fingerprints use line text, so still accepted.
            wf = Path(d) / ".github" / "workflows" / "ci.yml"
            wf.write_text("# a new leading comment\n" + wf.read_text())
            self.assertEqual(audit.main([d, "--baseline", base, "--fail-on", "low"]), 0)
            # A genuinely new problem is reported.
            wf.write_text(wf.read_text() + '      - run: echo "${{ github.head_ref }}"\n')
            self.assertEqual(audit.main([d, "--baseline", base, "--fail-on", "high"]), 2)
            out = Path(d) / "o.json"
            audit.main([d, "--baseline", base, "--format", "json", "--output", str(out)])
            rep = json.loads(out.read_text())
        self.assertEqual(len(rep["findings"]), 1)
        self.assertEqual(rep["findings"][0]["rule"], "script-injection")
        self.assertGreater(rep["suppressed"]["baseline"], 0)

    def test_baseline_counts_duplicates_so_a_second_copy_is_new(self):
        line = '      - run: echo "${{ github.event.pull_request.title }}"\n'
        with repo(BAD) as d:
            base = str(Path(d) / "base.json")
            audit.main([d, "--write-baseline", base])
            wf = Path(d) / ".github" / "workflows" / "ci.yml"
            wf.write_text(wf.read_text() + line)
            kept, _, n_base = audit.suppress(audit.audit(d)[0], d, audit.load_baseline(base))
        self.assertTrue(any(f["rule"] == "script-injection" for f in kept))
        self.assertGreater(n_base, 0)

    def test_unreadable_baseline_is_an_error_not_a_pass(self):
        with repo(BAD) as d:
            self.assertEqual(audit.main([d, "--baseline", str(Path(d) / "missing.json")]), 1)

    def test_vendored_copies_match_source_ventures(self):
        # Drift guard: the action must not silently diverge from the venture it vendors.
        root = Path(__file__).resolve().parent.parent
        for name, _, _ in audit.CHECKS:
            src = root / ("deploy-concurrency-check" if name == "deploy-concurrency" else f"actions-{name}-check") / "check.py"
            if src.exists():
                self.assertEqual(src.read_text(), (audit.CHECKS_DIR / f"{name}.py").read_text(), name)


if __name__ == "__main__":
    unittest.main()
