"""Tests for biome_changed.py: which changed files get linted, with what config and version."""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import biome_changed as bc  # noqa: E402


class Roots(unittest.TestCase):
    def test_reads_the_real_workflows(self):
        roots = bc.lint_roots()
        # payapps-ci.yml: `biome ci .` in two apps and `biome ci packages scripts` at the root.
        for r in ("ventures/payapps/apps/payapps", "ventures/payapps/apps/payapps-site",
                  "ventures/payapps/packages", "ventures/payapps/scripts"):
            self.assertIn(r, roots)
        self.assertNotIn("ventures/payapps", roots)

    def test_regex_takes_paths_not_flags(self):
        m = bc.BIOME_CI.search("pnpm install\npnpm exec biome ci --reporter=github a b")
        self.assertEqual(m.group(1).split(), ["--reporter=github", "a", "b"])
        self.assertIsNone(bc.BIOME_CI.search("echo biome check ."))

    def test_under(self):
        self.assertTrue(bc.under("v/p/apps/x/a.ts", ["v/p/apps/x"]))
        self.assertFalse(bc.under("v/p/apps/xy/a.ts", ["v/p/apps/x"]))


class Groups(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = self.root = Path(self.tmp.name)
        v = root / "ventures" / "shop"
        (v / "apps" / "web" / "src").mkdir(parents=True)
        (v / "docs").mkdir()
        (v / "biome.json").write_text("{}")
        (v / "package.json").write_text(json.dumps({"devDependencies": {"@biomejs/biome": "^2.6.8"}}))
        (v / "apps" / "web" / "package.json").write_text(json.dumps({"name": "web"}))
        for f in ("apps/web/src/a.ts", "docs/b.json"):
            (v / f).write_text("x")

    def tearDown(self):
        self.tmp.cleanup()

    def test_groups_by_config_with_pinned_version(self):
        roots = ["ventures/shop/apps/web"]
        out = bc.groups(["ventures/shop/apps/web/src/a.ts", "ventures/shop/docs/b.json",
                         "ventures/shop/apps/web/src/gone.ts"], roots, self.root)
        self.assertEqual(out, {(self.root / "ventures" / "shop", "2.6.8"): ["apps/web/src/a.ts"]})

    def test_no_config_no_lint(self):
        (self.root / "ventures" / "shop" / "biome.json").unlink()
        self.assertEqual(bc.groups(["ventures/shop/apps/web/src/a.ts"],
                                   ["ventures/shop/apps/web"], self.root), {})

    def test_command_falls_back_to_pinned_npx(self):
        cmd = bc.command(self.root / "ventures" / "shop", "2.6.8", ["a.ts"])
        self.assertEqual(cmd[:5], ["npx", "-y", "-p", "@biomejs/biome@2.6.8", "biome"])
        self.assertEqual(cmd[-1], "a.ts")


class NothingToLint(unittest.TestCase):
    def test_docs_only_change_is_clean(self):
        lines = []
        self.assertEqual(bc.lint(["ventures/payapps/README.md"], out=lines.append), 0)
        self.assertIn("nothing to lint", lines[0])


if __name__ == "__main__":
    unittest.main()
