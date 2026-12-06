#!/usr/bin/env python3
"""Tests for the scanner runner. The parsers read trimmed real outputs of the
pinned tools (fixtures/outputs/, captured 2026-11-24 from the first
full-repository scan, secrets redacted by gitleaks itself); the rest checks
what decides a verdict: new-versus-base counting, the baseline, block
thresholds, staging that never copies planted scanner configs, and that a
tool failing never reads as a clean scan.

    python3 -m unittest discover -s platform/security -p 'test_*.py'
"""

from __future__ import annotations

import importlib.util
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location("security_scan_under_test", HERE / "scan.py")
scan = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = scan
_spec.loader.exec_module(scan)

OUT = HERE / "fixtures" / "outputs"
ROOT = Path("/scan-root")


def load(name):
    return json.loads((OUT / name).read_text(encoding="utf-8"))


def F(tool="semgrep", rule="r", sev="high", path="a.py", h="x"):
    return scan.Finding(tool, rule, sev, path, 1, "m", h)


class Parsers(unittest.TestCase):
    def test_gitleaks_is_critical_and_redacted(self):
        got = scan.parse_gitleaks(load("gitleaks.json"), ROOT)
        self.assertEqual(len(got), 2)
        self.assertTrue(all(f.severity == "critical" for f in got))
        self.assertTrue(all(f.path.startswith("ventures/terraform-plan-secret-exposure-check/") for f in got))
        self.assertNotIn("AKIA", json.dumps([f.__dict__ for f in got]))

    def test_zizmor_uses_the_primary_location(self):
        got = {f.rule: f for f in scan.parse_zizmor(load("zizmor.json"), ROOT)}
        self.assertEqual(got["github-app"].severity, "high")
        self.assertRegex(got["github-app"].path, r"\.github/workflows/priv-[\w-]+\.yml$")
        self.assertIsInstance(got["github-app"].line, int)
        self.assertEqual(got["adhoc-packages"].severity, "low")

    def test_zizmor_low_confidence_high_is_not_blocking(self):
        data = load("zizmor.json")
        data[0]["determinations"] = {"severity": "High", "confidence": "Low"}
        self.assertEqual(scan.parse_zizmor(data, ROOT)[0].severity, "medium")

    def test_trivy(self):
        got = scan.parse_trivy(load("trivy.json"), ROOT)
        self.assertEqual(len(got), 3)
        self.assertTrue(all(f.rule.startswith(("DS-", "AWS-", "AVD-")) for f in got), [f.rule for f in got])
        self.assertTrue(all(f.severity in scan.SEV_RANK for f in got))

    def test_checkov_severity_from_curated_list(self):
        data = load("checkov.json")
        ids = [c["check_id"] for c in data[0]["results"]["failed_checks"]]
        got = scan.parse_checkov(data, ROOT, {ids[0]})
        self.assertEqual([f.severity for f in got], ["high", "medium"])
        self.assertEqual(got[0].path, "platform/counter/deploy/Dockerfile")

    def test_osv_cvss_to_severity(self):
        got = scan.parse_osv(load("osv.json"), ROOT)
        self.assertEqual(got[0].rule, "GHSA-2v37-7h3g-55p8")
        self.assertEqual(got[0].severity, "high")  # max_severity 8.2

    def test_osv_malicious_package_is_critical(self):
        self.assertEqual(scan._osv_severity({"max_severity": ""}, ["MAL-2026-1"]), "critical")
        self.assertEqual(scan._osv_severity({"max_severity": ""}, ["GHSA-x"]), "medium")
        self.assertEqual(scan._osv_severity({"max_severity": "9.8"}, ["GHSA-x"]), "critical")

    def test_semgrep_local_rule_ids_lose_their_prefix(self):
        data = {"results": [{"check_id": "platform.security.semgrep.py-eval-exec-dynamic", "path": "a.py",
                             "start": {"line": 3}, "extra": {"severity": "ERROR", "message": "m"}}]}
        got = scan.parse_semgrep(data, ROOT)
        self.assertEqual((got[0].rule, got[0].severity), ("py-eval-exec-dynamic", "high"))
        self.assertEqual(scan.parse_semgrep(data, ROOT, tool="semgrep-registry")[0].rule, data["results"][0]["check_id"])

    def test_liability_audit(self):
        data = {"findings": [{"id": "advice-without-disclaimer", "severity": "high", "title": "t",
                              "evidence": [{"file": "index.html", "line": 4, "match": "tax advice"}]}]}
        got = scan.parse_liability(data, ROOT, "ventures/x")
        self.assertEqual((got[0].path, got[0].severity), ("ventures/x/index.html", "high"))


class Verdicts(unittest.TestCase):
    def test_only_findings_beyond_the_base_are_new(self):
        base = [F(h="a"), F(h="b")]
        head = [F(h="a"), F(h="b"), F(h="b"), F(h="c")]
        self.assertEqual([f.snippet_hash for f in scan.new_findings(base, head)], ["b", "c"])

    def test_threshold_and_baseline(self):
        tools = {"semgrep": {"block_at": "high"}, "trivy-config": {"block_at": "critical"}}
        baseline = [{"tool": "semgrep", "rule": "ok-rule", "path": "a.py", "reason": "constant input only"}]
        findings = [F(rule="bad"), F(rule="ok-rule"), F(sev="medium"), F(tool="trivy-config", sev="high"), F(tool="trivy-config", sev="critical")]
        blocking, reported = scan.verdict(findings, tools, baseline)
        self.assertEqual([(f.tool, f.rule, f.severity) for f in blocking], [("semgrep", "bad", "high"), ("trivy-config", "r", "critical")])
        self.assertEqual([f.accepted for f in reported if f.rule == "ok-rule"], ["constant input only"])

    def test_baseline_fingerprint_must_match_when_given(self):
        e = [{"tool": "semgrep", "rule": "r", "path": "*.py", "fingerprint": "zzz", "reason": "x"}]
        self.assertIsNone(scan.accepted_by(F(h="x"), e))
        self.assertEqual(scan.accepted_by(F(h="zzz"), e), "x")

    def test_missing_required_tool_fails(self):
        tools = {"gitleaks": {"required": True}, "osv-scanner": {"required": False}}
        status = {"gitleaks": "MISSING: not installed", "osv-scanner": "ERROR: network"}
        self.assertEqual(scan.failed_required(status, tools), ["gitleaks"])

    def test_repo_files_load(self):
        tools = scan.load_tools()
        self.assertEqual(set(tools) >= {"gitleaks", "semgrep", "osv-scanner", "checkov", "trivy-config", "zizmor", "liability-audit"}, True)
        for name, spec in tools.items():
            if spec["kind"] == "pip":
                self.assertTrue((HERE / spec["lock"]).is_file(), name)
                self.assertIn("--hash=sha256:", (HERE / spec["lock"]).read_text())
            if spec["kind"] == "go":
                self.assertRegex(spec["go_sum"], r"^h1:[A-Za-z0-9+/]{43}=$")
                self.assertRegex(spec["version"], r"^v\d+\.\d+\.\d+$")
        # Every accepted finding names a known tool, one exact rule, a specific path and a reason.
        for e in scan.load_baseline():
            self.assertIn(e.get("tool"), tools, e)
            self.assertNotIn(e.get("rule"), (None, "", "*"), e)
            self.assertNotIn(str(e.get("path", "")).strip("*/"), ("", "."), e)
            self.assertGreater(len(str(e.get("reason", ""))), 40, e)
            # A reason that quotes the flagged literal raises the alert again on
            # this file (an insecure-websocket URL: code-scanning #1804).
            self.assertNotIn("ws:/" + "/", str(e.get("reason", "")), e)
        # Nor may the scanner's own config quote it: a comment in tools.yaml
        # explaining which rules match text files did, and became #1958.
        for name in ("tools.yaml", "baseline.yaml"):
            self.assertNotIn("ws:/" + "/", (HERE / name).read_text(encoding="utf-8"), name)


class BaselineDuplicateKeys(unittest.TestCase):
    """P117: a merge resolution that fuses two appended entries must fail loudly."""

    def write(self, text):
        d = tempfile.mkdtemp()
        p = Path(d) / "baseline.yaml"
        p.write_text(text, encoding="utf-8")
        return p

    def test_fused_entry_raises(self):
        p = self.write("accepted:\n- tool: trivy-image\n  rule: CVE-1\n  path: a\n"
                       "  tool: trivy-image\n  rule: CVE-2\n  path: b\n")
        with self.assertRaisesRegex(Exception, "duplicate key 'tool'"):
            scan.load_baseline(p)

    def test_separate_entries_load(self):
        p = self.write("accepted:\n- tool: trivy-image\n  rule: CVE-1\n- tool: trivy-image\n  rule: CVE-2\n")
        self.assertEqual([e["rule"] for e in scan.load_baseline(p)], ["CVE-1", "CVE-2"])


class Sarif(unittest.TestCase):
    """The full-repo reading goes to code scanning, then to the session queue."""

    def test_one_run_per_tool_with_its_own_category(self):
        doc = scan.sarif([F(rule="a", sev="critical"), F(rule="a", sev="high", h="y"), F(tool="gitleaks", rule="k", path="b.env")],
                         {"semgrep": "1.184.0", "gitleaks": "v8.30.1", "checkov": "3.4.3"})
        self.assertEqual(doc["version"], "2.1.0")
        runs = {r["tool"]["driver"]["name"]: r for r in doc["runs"]}
        self.assertEqual(set(runs), {"semgrep", "gitleaks", "checkov"})
        self.assertEqual(len({r["automationDetails"]["id"] for r in doc["runs"]}), 3)
        # A tool that ran clean still gets an empty run, so its fixed alerts close.
        self.assertEqual(runs["checkov"]["results"], [])
        sem = runs["semgrep"]
        self.assertEqual(len(sem["results"]), 2)
        self.assertEqual(len(sem["tool"]["driver"]["rules"]), 1)
        self.assertEqual(sem["tool"]["driver"]["rules"][0]["properties"]["security-severity"], "9.5")
        r0 = sem["results"][0]
        self.assertEqual(r0["level"], "error")
        self.assertEqual(r0["locations"][0]["physicalLocation"]["artifactLocation"]["uri"], "a.py")
        self.assertEqual(r0["locations"][0]["physicalLocation"]["region"]["startLine"], 1)
        self.assertEqual(r0["partialFingerprints"], {"scanLineHash/v1": "x"})

    def test_gitleaks_message_stays_redacted(self):
        fake = "AKIA" + "Q" * 16  # built at run time so the tree holds no key-shaped literal
        found = scan.parse_gitleaks([{"File": "/scan-root/x.env", "StartLine": 2, "RuleID": "aws-access-token",
                                      "Description": "AWS key", "Secret": fake, "Match": fake}], ROOT)
        text = json.dumps(scan.sarif(found))
        self.assertNotIn(fake, text)
        self.assertIn("secret redacted", text)

    def test_cli_writes_sarif_of_blocking_findings_only(self):
        found = {"status": {"semgrep": "ok: 2 finding(s)", "osv-scanner": "ERROR: network"},
                 "findings": [F(rule="bad"), F(rule="minor", sev="low")]}
        with tempfile.TemporaryDirectory() as tmp, mock.patch.object(scan, "scan_repo", return_value=found), \
                mock.patch.dict("os.environ", {"GITHUB_STEP_SUMMARY": ""}), mock.patch("sys.stdout"):
            out = Path(tmp)
            self.assertEqual(scan.main(["repo", "--root", tmp, "--tools-dir", tmp, "--out", tmp, "--sarif", str(out / "s.sarif")]), 0)
            doc = json.loads((out / "s.sarif").read_text())
        self.assertEqual([r["tool"]["driver"]["name"] for r in doc["runs"]], ["semgrep"])  # osv did not run: no run, its alerts stay
        self.assertEqual([x["ruleId"] for x in doc["runs"][0]["results"]], ["bad"])


class Staging(unittest.TestCase):
    def test_planted_configs_symlinks_and_fixtures_are_not_staged(self):
        with tempfile.TemporaryDirectory() as t:
            tree, dest = Path(t, "tree"), Path(t, "dest")
            (tree / "app").mkdir(parents=True)
            (tree / "app" / "a.py").write_text("x\n")
            (tree / "app" / ".gitleaks.toml").write_text("[allowlist]\n")
            (tree / "app" / "fixtures").mkdir()
            (tree / "app" / "fixtures" / "bad.py").write_text("x\n")
            (tree / "app" / "link.py").symlink_to("/etc/hostname")
            got = scan.stage(tree, ["app/a.py", "app/.gitleaks.toml", "app/fixtures/bad.py", "app/link.py"], dest)
            self.assertEqual(got, ["app/a.py"])
            self.assertEqual(sorted(p.name for p in dest.rglob("*") if p.is_file()), ["a.py"])

    def test_whole_dirs_for_iac(self):
        with tempfile.TemporaryDirectory() as t:
            tree = Path(t, "tree")
            (tree / "infra").mkdir(parents=True)
            for n in ("main.tf", "variables.tf"):
                (tree / "infra" / n).write_text("x\n")
            got = scan.stage(tree, ["infra/main.tf"], Path(t, "d"), whole_dirs=True)
            self.assertEqual(got, ["infra/main.tf", "infra/variables.tf"])

    def test_selected_honours_globs_and_excludes(self):
        self.assertEqual(scan.selected(["a/x.py", "a/x.md", "a/fixtures/y.py"], ["*.py"]), ["a/x.py"])


class ToolFailureIsNotClean(unittest.TestCase):
    def test_empty_output_is_an_error(self):
        proc = subprocess.CompletedProcess(["x"], 1, stdout="", stderr="boom")
        with self.assertRaises(RuntimeError):
            scan._json_out(proc)

    def test_pr_scan_reports_crash(self):
        with tempfile.TemporaryDirectory() as t:
            for side in ("b", "h"):
                Path(t, side).mkdir()
                Path(t, side, "a.py").write_text("x\n")
            tools = {"semgrep": {"kind": "pip", "lock": "locks/semgrep.txt", "binary": "semgrep", "paths": ["*.py"], "required": True}}
            with mock.patch.object(scan, "scan_tool", side_effect=RuntimeError("exit 2")):
                res = scan.scan_pr(Path(t, "b"), Path(t, "h"), ["a.py"], tools, Path(t, "tools"))
            self.assertTrue(res["status"]["semgrep"].startswith("ERROR"))
            self.assertEqual(scan.failed_required(res["status"], tools), ["semgrep"])

    def test_missing_tool_reported(self):
        with self.assertRaises(scan.ToolMissing):
            scan.tool_bin("gitleaks", {"kind": "go", "binary": "gitleaks"}, Path("/nonexistent"))


class Applicable(unittest.TestCase):
    def test_a_docs_pr_needs_gitleaks_and_the_registry_rules(self):
        tools = scan.load_tools()
        self.assertEqual(scan.applicable(tools, ["docs/posts/a.md"]), {"gitleaks", "semgrep-registry"})
        self.assertIn("zizmor", scan.applicable(tools, [".github/workflows/x.yml"]))
        self.assertIn("checkov", scan.applicable(tools, ["platform/aws/stacks/x/main.tf"]))
        self.assertIn("liability-audit", scan.applicable(tools, ["ventures/x/index.html"]))



    def test_registry_rules_see_the_files_the_full_scan_flagged(self):
        # The full-repo reading scans every file; these paths drew alerts there that
        # their own PRs never scanned (#1804-#1807, 2026-11-30).
        tools = scan.load_tools()
        for path in ("prompts/runs/2026-11-30-session_x.json", "platform/security/baseline.yaml",
                     "platform/security/codeql-triage.json", "docs/reports/x.md"):
            self.assertIn("semgrep-registry", scan.applicable(tools, [path]), path)


class ConcatenatedJson(unittest.TestCase):
    def test_one_document_unchanged(self):
        self.assertEqual(scan._loads_concatenated('{"a": 1}'), {"a": 1})
        self.assertEqual(scan._loads_concatenated('[{"a": 1}, {"b": 2}]'), [{"a": 1}, {"b": 2}])

    def test_back_to_back_documents_become_a_list(self):
        text = '{"check_type": "terraform", "results": {}}\n{"check_type": "dockerfile", "results": {}}\n'
        docs = scan._loads_concatenated(text)
        self.assertEqual([d["check_type"] for d in docs], ["terraform", "dockerfile"])

    def test_garbage_still_raises(self):
        with self.assertRaises(ValueError):
            scan._loads_concatenated('{"a": 1} not-json')


class ContainerImages(unittest.TestCase):
    def test_dockerfile_refs_skip_stages_scratch_and_variables(self):
        text = ("ARG BASE=python\nFROM --platform=linux/amd64 node:22@sha256:abc AS build\nFROM build AS test\n"
                "FROM ${BASE}:3.12\nFROM scratch\nfrom python:3.12-slim\n")
        refs = scan.image_refs("app/Dockerfile", text)
        self.assertEqual(refs, ["node:22@sha256:abc", "python:3.12-slim"])
        unpinned = scan.unpinned_images("app/Dockerfile", refs)
        self.assertEqual([(f.rule, f.severity) for f in unpinned], [("image-not-pinned-by-digest", "medium")])
        self.assertIn("python:3.12-slim", unpinned[0].message)

    def test_compose_refs(self):
        text = "services:\n  db:\n    image: postgres:16\n  app:\n    image: \"${APP_IMAGE}\"\n  c:\n    image: 'redis:7' # cache\n"
        self.assertEqual(scan.image_refs("docker-compose.override.yml", text), ["postgres:16", "redis:7"])

    def test_parser_on_real_trivy_output(self):
        got = scan.parse_trivy_image(load("trivy-image.json"), "alpine:3.18.0", "app/Dockerfile")
        self.assertEqual(len(got), 3)
        self.assertEqual(got[0].severity, "critical")
        self.assertTrue(all(f.path == "app/Dockerfile" and f.tool == "trivy-image" for f in got))
        self.assertIn("fixed in", got[0].message)
        # Same package and image on both sides of a PR gives the same key, so it is not "new".
        again = scan.parse_trivy_image(load("trivy-image.json"), "alpine:3.18.0", "app/Dockerfile")
        self.assertEqual(scan.new_findings(again, got), [])

    def test_unfetchable_image_is_a_finding_not_a_clean_scan(self):
        with tempfile.TemporaryDirectory() as t:
            root, work = Path(t, "tree"), Path(t, "work")
            (root / "app").mkdir(parents=True)
            work.mkdir()
            (root / "app" / "Dockerfile").write_text("FROM demo/app:latest\nFROM alpine:3.18.0@sha256:abc\n")

            def fake_run(argv, **kw):
                image = argv[-1]
                if image.startswith("demo/"):
                    return subprocess.CompletedProcess(argv, 1, stdout="", stderr="FATAL unable to find the specified image")
                Path(argv[argv.index("--output") + 1]).write_text(json.dumps(load("trivy-image.json")))
                return subprocess.CompletedProcess(argv, 0, stdout="", stderr="")

            with mock.patch.object(scan, "run", side_effect=fake_run):
                got = scan.scan_images(Path("/bin/trivy"), root, None, scan.load_tools()["trivy-image"]["paths"], work)
        rules = sorted({f.rule for f in got})
        self.assertIn("image-not-scanned", rules)
        self.assertIn("image-not-pinned-by-digest", rules)
        self.assertIn("CVE-2022-48174", rules)
        nf = next(f for f in got if f.rule == "image-not-scanned")
        self.assertIn("demo/app:latest", nf.message)

    def test_upgraded_stage_refs(self):
        up = scan.upgraded_stage_refs
        self.assertEqual(up("a/Dockerfile", "FROM nginx:1@sha256:a\nCOPY . /x\nRUN apk upgrade --no-cache\n"), {"nginx:1@sha256:a"})
        self.assertEqual(up("a/Dockerfile", "FROM debian:12\nRUN apt-get update \\\n && apt-get upgrade -y \\\n && rm -rf /var/lib/apt/lists/*\n"),
                         {"debian:12"})
        self.assertEqual(up("a/Dockerfile", "FROM debian:12\nRUN apt-get -y dist-upgrade && apt-get update\n"), {"debian:12"})
        # Not a full upgrade from a fresh index: no index refresh, named packages only, a comment, a Compose file.
        for path, text in [("a/Dockerfile", "FROM alpine:3\nRUN apk upgrade\n"),
                           ("a/Dockerfile", "FROM debian:12\nRUN apt-get upgrade -y\n"),
                           ("a/Dockerfile", "FROM alpine:3\nRUN apk upgrade --no-cache openssl\n"),
                           ("a/Dockerfile", "FROM debian:12\nRUN apt-get update && apt-get install -y --only-upgrade libssl3\n"),
                           ("a/Dockerfile", "FROM alpine:3\n# RUN apk upgrade --no-cache\nRUN apk add --no-cache curl\n"),
                           ("docker-compose.yml", "services:\n  a:\n    image: alpine:3\n")]:
            self.assertEqual(up(path, text), set(), text)
        # The upgrade belongs to its stage: the runtime stage on the same image without one is not covered.
        text = "FROM alpine:3 AS build\nRUN apk upgrade --no-cache\nFROM alpine:3\nCOPY --from=build /o /o\n"
        self.assertEqual(up("a/Dockerfile", text), set())
        text = "FROM golang:1 AS build\nRUN go build\nFROM alpine:3\nRUN apk upgrade --no-cache && apk add --no-cache ca-certificates\n"
        self.assertEqual(up("a/Dockerfile", text), {"alpine:3"})

    def test_os_package_findings_dropped_only_when_every_user_upgrades(self):
        data = load("trivy-image.json")
        self.assertEqual(scan.parse_trivy_image(data, "alpine:3.18.0", "a/Dockerfile", os_upgraded=True), [])
        mixed = {"Results": data["Results"] + [{"Class": "lang-pkgs", "Type": "node-pkg", "Vulnerabilities": [
            {"VulnerabilityID": "CVE-2099-1", "PkgName": "x", "InstalledVersion": "1", "FixedVersion": "2", "Severity": "HIGH"}]}]}
        kept = scan.parse_trivy_image(mixed, "alpine:3.18.0", "a/Dockerfile", os_upgraded=True)
        self.assertEqual([f.rule for f in kept], ["CVE-2099-1"])  # language packages are never dropped
        with tempfile.TemporaryDirectory() as t:
            root, work = Path(t, "tree"), Path(t, "work")
            for app, run_line in [("a", "RUN apk upgrade --no-cache\n"), ("b", "")]:
                (root / app).mkdir(parents=True)
                (root / app / "Dockerfile").write_text("FROM alpine:3.18.0@sha256:abc\n" + run_line)
            work.mkdir()

            def fake_run(argv, **kw):
                Path(argv[argv.index("--output") + 1]).write_text(json.dumps(data))
                return subprocess.CompletedProcess(argv, 0, stdout="", stderr="")

            pats = scan.load_tools()["trivy-image"]["paths"]
            with mock.patch.object(scan, "run", side_effect=fake_run):
                both = scan.scan_images(Path("/bin/trivy"), root, None, pats, work)
                only_a = scan.scan_images(Path("/bin/trivy"), root, ["a/Dockerfile"], pats, work)
        # b ships the image without an upgrade: the findings stay, filed under b, not under a.
        self.assertEqual({f.path for f in both}, {"b/Dockerfile"})
        self.assertEqual(len(both), 3)
        self.assertEqual(only_a, [])

    def test_applicable_and_not_required(self):
        tools = scan.load_tools()
        self.assertIn("trivy-image", scan.applicable(tools, ["ventures/x/Dockerfile"]))
        self.assertIn("trivy-image", scan.applicable(tools, ["ventures/x/docker-compose.yml"]))
        self.assertNotIn("trivy-image", scan.applicable(tools, ["ventures/x/main.tf"]))
        self.assertFalse(tools["trivy-image"]["required"])
        self.assertEqual(tools["trivy-image"]["go_sum"], tools["trivy-config"]["go_sum"])


if __name__ == "__main__":
    unittest.main()
