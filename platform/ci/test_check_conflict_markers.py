#!/usr/bin/env python3
"""Tests for the conflict-marker guard.

The guard is only worth having if it is both sensitive (it catches the exact
shape that got past a green test suite on 2026-08-26) and quiet (a decorative
`=======` rule in a Markdown file must not fail the build, or the check gets
switched off within a week).
"""

import contextlib
import io
import os
import unittest
from unittest import mock
from pathlib import Path
from tempfile import TemporaryDirectory

import check_conflict_markers as guard

OPEN = "<" * 7
CLOSE = ">" * 7
BASE = "|" * 7
SPLIT = "=" * 7


class MarkersIn(unittest.TestCase):
    def write(self, name: str, text: str) -> Path:
        path = Path(self.tmp.name) / name
        path.write_text(text, encoding="utf-8")
        return path

    def setUp(self):
        self.tmp = TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def test_clean_file_reports_nothing(self):
        path = self.write("clean.yaml", "name: thing\ndescription: fine\n")
        self.assertEqual(guard.markers_in(path), [])

    def test_catches_the_venture_yaml_shape(self):
        """The real 2026-08-26 failure, reduced."""
        path = self.write(
            "VENTURE.yaml",
            f"name: cut-list-optimizer\n{OPEN} HEAD\ndescription: ours\n{SPLIT}\n"
            f"description: theirs\n{CLOSE} origin/main\nstage: prototype\n",
        )
        numbers = [number for number, _ in guard.markers_in(path)]
        self.assertEqual(numbers, [2, 4, 6], "open, split, and close all reported")

    def test_catches_a_diff3_base_marker(self):
        path = self.write("x.txt", f"{OPEN} HEAD\na\n{BASE} base\nb\n{SPLIT}\nc\n{CLOSE} main\n")
        self.assertTrue(any(line.startswith(BASE) for _, line in guard.markers_in(path)))

    def test_a_decorative_rule_alone_is_not_a_conflict(self):
        """A bare `=======` is legitimate Markdown. Reporting it would make the
        check noisy enough to be disabled, which is worse than not having it."""
        path = self.write("README.md", f"Heading\n{SPLIT}\n\nSome prose.\n")
        self.assertEqual(guard.markers_in(path), [])

    def test_a_split_is_reported_once_the_file_is_already_suspect(self):
        path = self.write("README.md", f"Heading\n{SPLIT}\n\n{OPEN} HEAD\nx\n{CLOSE} main\n")
        numbers = [number for number, _ in guard.markers_in(path)]
        self.assertEqual(numbers, [2, 4, 6])

    def test_a_marker_must_start_the_line(self):
        """Prose quoting a marker mid-sentence is not a conflict."""
        path = self.write("notes.md", f"Git writes `{OPEN} HEAD` into the file.\n")
        self.assertEqual(guard.markers_in(path), [])

    def test_binary_content_is_skipped_rather_than_crashing(self):
        path = Path(self.tmp.name) / "logo.png"
        path.write_bytes(b"\x89PNG\r\n\x1a\n\xff\xfe\x00\x01")
        self.assertEqual(guard.markers_in(path), [])


class Repository(unittest.TestCase):
    def test_the_repository_itself_is_clean(self):
        # The pull request job has only platform/ci in its tree, so there it
        # checks what the job checks: the files changed since the base it
        # names (CONFLICT_MARKERS_BASE). The push run on `main` checks the
        # whole tree.
        base = os.environ.get("CONFLICT_MARKERS_BASE")
        self.assertEqual(guard.main(["--changed", base] if base else []), 0)

    def test_a_committed_conflict_fails_the_check(self):
        with TemporaryDirectory() as root:
            bad = Path(root) / "ledger.yaml"
            bad.write_text(f"{OPEN} HEAD\na: 1\n{SPLIT}\na: 2\n{CLOSE} main\n", encoding="utf-8")
            with mock.patch.object(guard, "tracked_files", return_value=[bad]), \
                    mock.patch.object(guard, "REPO_ROOT", Path(root)), \
                    contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(guard.main([]), 1)
            self.assertIn("ledger.yaml:1", out.getvalue())

    def test_a_text_file_missing_from_a_sparse_checkout_fails_the_check(self):
        # CI checks out a sparse tree (P048). If it left out a file that could
        # hold a marker, scanning fewer files must not read as a clean pass.
        with TemporaryDirectory() as root:
            gone = Path(root) / "ventures" / "x" / "VENTURE.yaml"
            with mock.patch.object(guard, "tracked_files", return_value=[gone]), \
                    mock.patch.object(guard, "REPO_ROOT", Path(root)), \
                    contextlib.redirect_stdout(io.StringIO()) as out:
                self.assertEqual(guard.main([]), 1)
            self.assertIn("ventures/x/VENTURE.yaml", out.getvalue())

    def test_a_binary_format_may_be_left_out_of_the_checkout(self):
        with TemporaryDirectory() as root:
            audio = Path(root) / "docs" / "episode.mp3"
            with mock.patch.object(guard, "tracked_files", return_value=[audio]), \
                    mock.patch.object(guard, "REPO_ROOT", Path(root)), \
                    contextlib.redirect_stdout(io.StringIO()):
                self.assertEqual(guard.main([]), 0)


class ChangedSince(unittest.TestCase):
    """`--changed <base>`: the pull request mode, which reads only the files
    that differ from the base, from git objects, with no working tree."""

    def git(self, *args: str) -> str:
        return guard.git(*args, root=self.root).decode().strip()

    def commit(self, files: dict[str, str | None], message: str) -> str:
        for name, text in files.items():
            path = self.root / name
            if text is None:
                self.git("rm", "-q", name)
                continue
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_text(text, encoding="utf-8")
            self.git("add", name)
        self.git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-qm", message)
        return self.git("rev-parse", "HEAD")

    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.git("init", "-q")
        # A marker already on the base is the base's problem (its own push
        # run reports it); the PR mode must not blame the PR for it.
        self.base = self.commit(
            {"old.md": f"{OPEN} ours\nx\n{SPLIT}\ny\n{CLOSE} theirs\n", "keep.yaml": "a: 1\n", "gone.yaml": "b: 2\n"},
            "base",
        )

    def test_a_marker_in_a_changed_file_is_found(self):
        self.commit({"ventures/x/VENTURE.yaml": f"name: x\n{OPEN} HEAD\nslug: a\n{SPLIT}\nslug: b\n{CLOSE} main\n"}, "pr")
        found = guard.changed_findings(self.base, root=self.root)
        self.assertEqual({path for path, _, _ in found}, {"ventures/x/VENTURE.yaml"})
        self.assertEqual(len(found), 3)

    def test_unchanged_and_deleted_files_are_not_read(self):
        self.commit({"keep.yaml": "a: 2\n", "gone.yaml": None}, "pr")
        self.assertEqual(guard.changed_findings(self.base, root=self.root), [])

    def test_a_binary_change_is_skipped(self):
        (self.root / "img.bin").write_bytes(b"\xff\xfe\x00" + OPEN.encode())
        self.git("add", "img.bin")
        self.git("-c", "user.name=t", "-c", "user.email=t@example.invalid", "commit", "-qm", "bin")
        self.assertEqual(guard.changed_findings(self.base, root=self.root), [])

    def test_an_unknown_base_fails_closed(self):
        with contextlib.redirect_stdout(io.StringIO()) as out:
            code = guard.main(["--changed", "0" * 40])
        self.assertEqual(code, 1)
        self.assertIn("could not list or read", out.getvalue())

    def test_the_mode_needs_exactly_one_base(self):
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertEqual(guard.main(["--changed"]), 2)


if __name__ == "__main__":
    unittest.main()
