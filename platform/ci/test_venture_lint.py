"""Tests for venture_lint.py: which changed files get linted, with what config, version and binary.

No npm or Biome runs here. Run: python3 -m unittest test_venture_lint (from platform/ci/)
"""
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from unittest import mock  # noqa: E402

import venture_lint as bc  # noqa: E402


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

    def test_local_binary_preferred(self):
        cfg = self.root / "ventures" / "shop"
        b = cfg / "node_modules" / ".bin"
        b.mkdir(parents=True)
        (b / "biome").write_text("")
        with mock.patch.object(bc, "ROOT", self.root):
            exe, how = bc.biome_bin(cfg, "2.6.8")
        self.assertEqual((exe, how), (str(b / "biome"), "node_modules"))

    def test_cached_pinned_version_without_npx(self):
        cfg = self.root / "ventures" / "shop"
        cache = self.root / "cache"
        exe = cache / "biome-2.6.8" / "node_modules" / ".bin" / "biome"
        exe.parent.mkdir(parents=True)
        exe.write_text("")
        with mock.patch.object(bc, "ROOT", self.root), mock.patch.object(bc, "CACHE", cache), \
                mock.patch.object(bc.subprocess, "run") as run:
            got, how = bc.biome_bin(cfg, "2.6.8")
        run.assert_not_called()
        self.assertEqual(got, str(exe))
        self.assertIn("2.6.8", how)

    def test_range_pin_is_refused_not_guessed(self):
        with mock.patch.object(bc, "ROOT", self.root):
            exe, why = bc.biome_bin(self.root / "ventures" / "shop", ">=2", install=False)
        self.assertIsNone(exe)
        self.assertIn("no exact", why)

    def test_command_ci_and_fix(self):
        self.assertEqual(bc.command("biome", ["a.ts"])[:2], ["biome", "ci"])
        self.assertEqual(bc.command("biome", ["a.ts"], fix=True)[:3], ["biome", "check", "--write"])
        self.assertEqual(bc.command("biome", ["a.ts"])[-1], "a.ts")


class NothingToLint(unittest.TestCase):
    def test_docs_only_change_is_clean(self):
        lines = []
        self.assertEqual(bc.lint(["ventures/payapps/README.md"], out=lines.append), 0)
        self.assertIn("nothing to lint", lines[0])


class All(unittest.TestCase):
    def test_all_lists_only_the_linted_roots(self):
        # lint_roots() parses every workflow; read it once, not once per path
        # (inside the generator it ran for each of payapps' ~1,400 files: 9 s).
        roots = bc.lint_roots()
        paths = bc.venture_paths("payapps", roots)
        self.assertTrue(paths)
        self.assertTrue(all(bc.under(p, roots) for p in paths))

    def test_unlinted_venture_is_empty(self):
        self.assertEqual(bc.venture_paths("no-such-venture", bc.lint_roots()), [])


if __name__ == "__main__":
    unittest.main()
