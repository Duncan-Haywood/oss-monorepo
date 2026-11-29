#!/usr/bin/env python3
"""Unit tests for venture_lint: which config a file falls under, and the pinned version.

No npm or Biome here: biome_bin() is only reached through main(), which these do
not call with files. Run: python3 -m unittest test_venture_lint (from platform/ci/)
"""
import json
import tempfile
import unittest
from pathlib import Path
from unittest import mock

import venture_lint as vl


class Layout(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        root = Path(self.tmp.name)
        self.patch = mock.patch.object(vl, "ROOT", root)
        self.patch.start()
        self.v = root / "ventures" / "shop"
        (self.v / "apps" / "web" / "src").mkdir(parents=True)
        (self.v / "biome.json").write_text('{"root": true}')
        (self.v / "package.json").write_text(json.dumps({"devDependencies": {"@biomejs/biome": "2.6.8"}}))
        nested = root / "ventures" / "takeoff" / "apps" / "app"
        nested.mkdir(parents=True)
        (nested / "biome.json").write_text('{\n  "root": false\n}')
        self.root = root

    def tearDown(self):
        self.patch.stop()
        self.tmp.cleanup()

    def test_file_maps_to_nearest_root_config(self):
        self.assertEqual(vl.venture_of("ventures/shop/apps/web/src/a.ts"), self.v)

    def test_nested_root_false_config_is_not_a_venture(self):
        # it extends a parent config that lives in private-monorepo, not here
        self.assertIsNone(vl.venture_of("ventures/takeoff/apps/app/a.mjs"))

    def test_outside_ventures_is_ignored(self):
        (self.root / "biome.json").write_text("{}")
        self.assertIsNone(vl.venture_of("platform/ci/a.mjs"))

    def test_pinned_version_exact_and_caret(self):
        self.assertEqual(vl.pinned_version(self.v), "2.6.8")
        (self.v / "package.json").write_text(json.dumps({"devDependencies": {"@biomejs/biome": "^2.6.8"}}))
        self.assertEqual(vl.pinned_version(self.v), "2.6.8")

    def test_range_or_missing_pin_is_none(self):
        (self.v / "package.json").write_text(json.dumps({"devDependencies": {"@biomejs/biome": ">=2"}}))
        self.assertIsNone(vl.pinned_version(self.v))
        (self.v / "package.json").unlink()
        self.assertIsNone(vl.pinned_version(self.v))

    def test_local_binary_preferred(self):
        b = self.v / "node_modules" / ".bin"
        b.mkdir(parents=True)
        (b / "biome").write_text("")
        exe, how = vl.biome_bin(self.v)
        self.assertEqual(exe, str(b / "biome"))
        self.assertIn("node_modules", how)


if __name__ == "__main__":
    unittest.main()
