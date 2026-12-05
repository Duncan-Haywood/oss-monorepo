import subprocess
import tempfile
import unittest
from pathlib import Path

import check_shallow_refspec as c


class UnforcedTest(unittest.TestCase):
    def test_the_usage_data_line_before_the_fix_is_flagged(self):
        line = "git(['fetch', '-q', '--depth=1', 'origin', `${BRANCH}:refs/remotes/origin/${BRANCH}`]);"
        self.assertEqual(c.unforced(line), ["${BRANCH}:refs/remotes/origin/${BRANCH}"])

    def test_shell_and_python_spellings_are_flagged(self):
        self.assertEqual(c.unforced("git fetch --depth 1 origin main:refs/remotes/origin/main"),
                         ["main:refs/remotes/origin/main"])
        self.assertEqual(c.unforced('run(["git", "fetch", "--depth=40", "origin", "main:refs/ci/base"])'),
                         ["main:refs/ci/base"])

    def test_forced_unshallow_and_plain_fetches_pass(self):
        self.assertEqual(c.unforced("git(['fetch', '--depth=1', 'origin', `+${B}:refs/remotes/origin/${B}`])"), [])
        self.assertEqual(c.unforced('git fetch --depth=1 origin "+$src:refs/ci/base-main"'), [])
        self.assertEqual(c.unforced("git fetch origin main:refs/remotes/origin/main"), [])
        self.assertEqual(c.unforced("git fetch --depth=40 origin main"), [])
        self.assertEqual(c.unforced("git show origin/main:refs/x --depth"), [])

    def test_depth_fetches_of_main_are_flagged(self):
        # security_next.py's step-0 fetch left a 976-commit clone with 1 (2026-11-29).
        self.assertTrue(c.cuts_main('git("fetch", "-q", "--depth=1", "origin", QUEUE_BRANCH, "main")'))
        self.assertTrue(c.cuts_main("`git fetch --depth=40 origin main` and rerun"))
        self.assertTrue(c.cuts_main('git(repo, "fetch", "--depth=200", "origin", "+refs/heads/main:refs/remotes/origin/main")'))
        self.assertFalse(c.cuts_main("# the old `git fetch --depth=1 origin main` cut history"))
        self.assertFalse(c.cuts_main('git("fetch", "--depth=1", "origin", "usage-data")'))
        self.assertFalse(c.cuts_main('git("fetch", "origin", "main")'))
        self.assertFalse(c.cuts_main('fetch --depth=1 origin domain-list'))

    def test_scan_main_skips_the_files_that_describe_the_trap(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bad = "git fetch --depth=1 origin main\n"
            rels = ["tool.py", "platform/ci/fetch_ref.py", "test_tool.py"]
            for rel in rels:
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(bad)
            self.assertEqual(c.scan_main(root, rels), [("tool.py", 1)])

    def test_scan_skips_workflows_tests_and_other_suffixes(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            bad = "git fetch --depth=1 origin a:refs/remotes/origin/a\n"
            for rel in ["tool.sh", ".github/workflows/x.sh", "test_tool.py", "a.test.mjs", "notes.md"]:
                (root / rel).parent.mkdir(parents=True, exist_ok=True)
                (root / rel).write_text(bad)
            got = c.scan(root, ["tool.sh", ".github/workflows/x.sh", "test_tool.py", "a.test.mjs", "notes.md"])
            self.assertEqual(got, [("tool.sh", 1, "a:refs/remotes/origin/a")])

    def test_main_fails_on_a_bad_tree_and_the_real_tree_is_clean(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            subprocess.run(["git", "init", "-q"], cwd=root, check=True)
            (root / "pull.mjs").write_text("execFileSync('git', ['fetch', '--depth=1', 'origin', 'x:refs/x']);\n")
            subprocess.run(["git", "add", "pull.mjs"], cwd=root, check=True)
            self.assertEqual(c.main(root), 1)
        self.assertEqual(c.main(), 0)


if __name__ == "__main__":
    unittest.main()
