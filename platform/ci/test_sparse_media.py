#!/usr/bin/env python3
"""Tests for sparse_media.py against a throwaway git repository.

Run: python3 -m unittest test_sparse_media   (from platform/ci/)
"""
import subprocess
import tempfile
import unittest
from pathlib import Path

import sparse_media

FILES = ["ventures/a/audio/s.mp3", "ventures/a/x.mjs", "ventures/b/video/v.mp4",
         "ventures/b/y.mjs", "docs/podcast/audio/e.mp3", "research/x/r.py", "top.md"]


def run(root, *args):
    subprocess.run(["git", *args], cwd=root, check=True, capture_output=True, text=True)


class SparseMedia(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        run(self.root, "init", "-q")
        for f in FILES:
            p = self.root / f
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text(f)
        run(self.root, "add", "-A")
        run(self.root, "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-qm", "i")

    def sparse(self):
        # The patterns ventures-tests.yml hands actions/checkout.
        run(self.root, "sparse-checkout", "set", "--no-cone", "/*", "!*.mp3", "!*.mp4")

    def present(self):
        return sorted(f for f in FILES if (self.root / f).exists())

    def test_checkout_leaves_out_only_media(self):
        self.sparse()
        self.assertEqual(self.present(), ["research/x/r.py", "top.md", "ventures/a/x.mjs", "ventures/b/y.mjs"])

    def test_adds_back_the_media_of_the_ventures_under_test_only(self):
        self.sparse()
        out = sparse_media.restore("abc", self.root, slugs_since=lambda base: ["b"])
        self.assertIn("added 1", out)
        self.assertIn("ventures/b/video/v.mp4", self.present())
        self.assertNotIn("ventures/a/audio/s.mp3", self.present())
        self.assertNotIn("docs/podcast/audio/e.mp3", self.present())

    def test_bare_directory_pattern_would_not_win(self):
        # Why patterns() ends in `**`: this is the mistake it avoids.
        self.sparse()
        run(self.root, "sparse-checkout", "add", "/ventures/b/")
        self.assertNotIn("ventures/b/video/v.mp4", self.present())

    def test_no_base_means_the_whole_tree(self):
        for base in ("", sparse_media.ZERO):
            self.sparse()
            self.assertIn("disabled", sparse_media.restore(base, self.root))
            self.assertEqual(self.present(), sorted(FILES))

    def test_unknown_ventures_means_the_whole_tree(self):
        self.sparse()

        def boom(base):
            raise subprocess.CalledProcessError(128, ["git", "diff"])

        self.assertIn("could not list", sparse_media.restore("abc", self.root, slugs_since=boom))
        self.assertEqual(self.present(), sorted(FILES))

    def test_never_narrows_a_full_checkout(self):
        out = sparse_media.restore("abc", self.root, slugs_since=lambda base: ["b"])
        self.assertIn("not sparse", out)
        self.assertEqual(self.present(), sorted(FILES))

    def test_no_changed_venture_adds_nothing(self):
        self.sparse()
        self.assertIn("added 0", sparse_media.restore("abc", self.root, slugs_since=lambda base: []))
        self.assertNotIn("ventures/a/audio/s.mp3", self.present())


if __name__ == "__main__":
    unittest.main()
