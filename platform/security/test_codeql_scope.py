"""Tests for codeql_scope.py: which pull requests get the venture fast lane."""
import os
import subprocess
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import codeql_scope as cs  # noqa: E402

BASE = "name: x\npaths-ignore:\n  - \"**/node_modules/**\"\n"


class VentureSlugsTest(unittest.TestCase):
    def test_single_venture_with_generated_indexes_and_run_record(self):
        changed = ["ventures/petal-and-wing/index.html", "ventures/petal-and-wing/src/a.mjs",
                   "portfolio/monetization/transition.json", "portfolio/monetization/verticals.json",
                   "prompts/runs/2026-12-01-session_x.json"]
        self.assertEqual(cs.venture_slugs(changed), {"petal-and-wing"})

    def test_any_shared_path_leaves_the_lane(self):
        for shared in ["platform/ci/land_pr.py", ".github/workflows/priv-codeql.yml",
                       "portfolio/router/validate.py", "prompts/goals.md", "CLAUDE.md",
                       "portfolio/monetization/verticals.py", "prompts/runs/sub/x.json",
                       "prompts/runs/x.py", "ventures/README.md", "ventures/CLAUDE.md"]:
            with self.subTest(shared=shared):
                self.assertIsNone(cs.venture_slugs(["ventures/a/x.js", shared]))

    def test_no_venture_or_empty_diff_is_full(self):
        self.assertIsNone(cs.venture_slugs([]))
        self.assertIsNone(cs.venture_slugs(["prompts/runs/x.json"]))

    def test_dot_dot_and_odd_slugs_are_full(self):
        self.assertIsNone(cs.venture_slugs(["ventures/a/../../platform/x.py"]))
        self.assertIsNone(cs.venture_slugs(["ventures/.hidden/x.js"]))

    def test_many_ventures_is_a_refactor(self):
        changed = [f"ventures/v{i}/x.js" for i in range(cs.MAX_VENTURES + 1)]
        self.assertIsNone(cs.venture_slugs(changed))


class ConfigTest(unittest.TestCase):
    def test_scoped_languages_get_paths_with_anchor(self):
        out = cs.scoped_config(BASE, "javascript-typescript", {"b", "a"})
        self.assertTrue(out.startswith(BASE.rstrip("\n")))
        self.assertIn("paths:\n  - ventures/a\n  - ventures/b\n  - platform/security/codeql-anchor\n", out)
        self.assertIn("node_modules", out)  # paths-ignore kept
        py = cs.scoped_config(BASE, "python", {"a"})
        self.assertIn("  - platform/security/codeql-anchor\n", py)

    def test_actions_and_full_lane_keep_base_unchanged(self):
        self.assertEqual(cs.scoped_config(BASE, "actions", {"a"}), BASE)
        self.assertEqual(cs.scoped_config(BASE, "python", None), BASE)

    def test_base_that_already_has_paths_is_left_alone(self):
        base = BASE + "paths:\n  - src\n"
        self.assertEqual(cs.scoped_config(base, "python", {"a"}), base)

    def test_anchors_exist(self):
        root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
        for lang, path in cs.ANCHORS.items():
            # A directory: the Python extractor fails on a file in `paths:`.
            self.assertTrue(os.path.isdir(os.path.join(root, path)), path)
            ext = ".py" if lang == "python" else ".mjs"
            self.assertTrue(
                any(f.endswith(ext) for f in os.listdir(os.path.join(root, path))),
                f"{path} holds no {ext} file for {lang}")


class DependentsTest(unittest.TestCase):
    def test_ventures_reaching_into_a_touched_one_join(self):
        def git(*args):
            self.assertEqual(args[:4], ("grep", "-l", "-F", "../a/"))
            return "ventures/b/src/x.mjs\nventures/a/self.mjs\nplatform/y.mjs\n"
        self.assertEqual(cs.dependents({"a"}, git), {"b"})


class MainTest(unittest.TestCase):
    """End to end on a throwaway repository: a base commit and a PR commit."""

    def repo(self, files, base=None):
        d = tempfile.mkdtemp()
        run = lambda *a: subprocess.run(["git", *a], cwd=d, check=True, capture_output=True)
        run("init", "-q")
        for path, text in (base or {}).items():
            os.makedirs(os.path.join(d, os.path.dirname(path)), exist_ok=True)
            open(os.path.join(d, path), "w").write(text)
        run("add", "-A")
        run("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "--allow-empty", "-m", "base")
        for path in files:
            full = os.path.join(d, path)
            os.makedirs(os.path.dirname(full), exist_ok=True)
            open(full, "w").write("x\n")
        run("add", "-A")
        run("-c", "user.email=t@t", "-c", "user.name=t", "commit", "-q", "-m", "pr")
        open(os.path.join(d, "cfg.yml"), "w").write(BASE)
        return d

    def scope(self, d, language):
        cwd = os.getcwd()
        try:
            os.chdir(d)
            with open(os.devnull, "w") as null:
                stdout, sys.stdout = sys.stdout, null
                try:
                    cs.main(["--language", language, "--config", "cfg.yml", "--out", "out.yml"])
                finally:
                    sys.stdout = stdout
            return open("out.yml").read()
        finally:
            os.chdir(cwd)

    def test_venture_only_pr_is_scoped(self):
        d = self.repo(["ventures/a/x.mjs", "prompts/runs/r.json"])
        self.assertIn("  - ventures/a\n", self.scope(d, "javascript-typescript"))
        self.assertEqual(self.scope(d, "actions"), BASE)

    def test_dependent_venture_joins_the_scope(self):
        # b (already on the base) imports ../a/; the PR touches only a
        d = self.repo(["ventures/a/x.mjs"],
                      base={"ventures/b/y.mjs": "import '../a/x.mjs';\n"})
        self.assertIn("  - ventures/a\n  - ventures/b\n", self.scope(d, "javascript-typescript"))

    def test_shared_change_is_full_apart_from_paused_research(self):
        d = self.repo(["ventures/a/x.mjs", "platform/ci/y.py"])
        out = self.scope(d, "python")
        self.assertEqual(out, BASE.replace("paths-ignore:\n", "paths-ignore:\n  - research/**\n"))
        self.assertNotIn("\npaths:", out)

    def test_a_research_change_keeps_research(self):
        d = self.repo(["research/r/a.py", "platform/ci/y.py"])
        self.assertEqual(self.scope(d, "python"), BASE)

    def test_a_language_the_pr_does_not_touch_is_anchor_only(self):
        # PR #21211's shape: workflows, Python and Markdown, no JS at all.
        d = self.repo([".github/workflows/w.yml", "platform/ci/y.py", "docs/n.md"])
        out = self.scope(d, "javascript-typescript")
        self.assertTrue(out.endswith("paths:\n  - " + cs.ANCHOR_DIR + "\n"), out)
        self.assertNotIn("  - research/**", out)
        self.assertNotIn("\npaths:", self.scope(d, "python"))
        self.assertEqual(self.scope(d, "actions"), BASE)

    def test_html_and_deletions_count_as_touching_javascript(self):
        self.assertTrue(cs.touches_language(["docs/page.html"], "javascript-typescript"))
        self.assertTrue(cs.touches_language(["a/b.TSX"], "javascript-typescript"))
        self.assertFalse(cs.touches_language(["a/b.json", "c.md", "d.py"], "javascript-typescript"))
        self.assertTrue(cs.touches_language(["x/stub.pyi"], "python"))
        self.assertTrue(cs.touches_language(["anything"], "actions"))

    def test_git_failure_falls_back_to_full(self):
        d = self.repo(["ventures/a/x.mjs"])
        cwd = os.getcwd()
        try:
            os.chdir(d)
            with open(os.devnull, "w") as null:
                err, sys.stderr = sys.stderr, null
                out, sys.stdout = sys.stdout, null
                try:
                    cs.main(["--language", "python", "--base", "no-such-ref", "--config", "cfg.yml",
                             "--out", "out.yml"])
                finally:
                    sys.stderr, sys.stdout = err, out
            self.assertEqual(open("out.yml").read(), BASE)
        finally:
            os.chdir(cwd)


if __name__ == "__main__":
    unittest.main()
