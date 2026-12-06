"""Tests for rule_id_claim.py: id parsing, the sequence top, and create-only claims on a local remote."""
import contextlib
import io
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parent))
import rule_id_claim as ric  # noqa: E402


def git(cwd, *args):
    subprocess.run(["git", "-C", str(cwd), *args], check=True, capture_output=True, text=True,
                   env={**os.environ, "GIT_AUTHOR_NAME": "t", "GIT_AUTHOR_EMAIL": "t@invalid",
                        "GIT_COMMITTER_NAME": "t", "GIT_COMMITTER_EMAIL": "t@invalid"})


class Parsing(unittest.TestCase):
    def test_only_three_digit_ids_count(self):
        text = 'rule: "INV-078", fixture "INV-2026-0042", number INV-1001, XINV-050, INV-07'
        self.assertEqual(ric.ids_in(text, "INV"), {78})

    def test_sequence_ends_at_a_wide_gap(self):
        self.assertEqual(ric.sequence_top({1, 2, 3, 5, 15, 16, 419}), 16)
        self.assertEqual(ric.sequence_top({1, 2, 3, 100, 202}), 3)
        self.assertEqual(ric.sequence_top(set()), 0)

    def test_holes_below_the_top(self):
        self.assertEqual(ric.holes({1, 2, 4, 6}, 6), [3, 5])

    def test_parse_claims_reads_only_this_prefix(self):
        ls = ("abc\trefs/heads/claim/rule-ids/inv-079\n"
              "def\trefs/heads/claim/rule-ids/xr-017\n"
              "fff\trefs/heads/claim/rule-ids/inv-oops\n"
              "123\trefs/heads/claim/payapps/inv-080\n")
        self.assertEqual(ric.parse_claims(ls, "INV"), {79: "abc"})


class ClaimAgainstLocalRemote(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        t = Path(self.tmp.name)
        self.bare = t / "origin.git"
        git(t, "init", "-q", "--bare", "-b", "main", str(self.bare))
        self.a = t / "a"
        git(t, "clone", "-q", str(self.bare), str(self.a))
        d = self.a / "ventures" / "einvoice-preflight"
        d.mkdir(parents=True)
        (d / "tax.mjs").write_text('push("INV-001"); push("INV-002"); push("INV-004"); '
                                   'invoice("INV-2026-1")\n')
        git(self.a, "add", "-A")
        git(self.a, "commit", "-q", "-m", "seed")
        git(self.a, "push", "-q", "origin", "main")
        git(self.a, "fetch", "-q", "origin")
        self.b = t / "b"
        git(t, "clone", "-q", str(self.bare), str(self.b))

    def tearDown(self):
        self.tmp.cleanup()

    def cli(self, repo, *args, session="s-a", prs=None):
        out = io.StringIO()
        with mock.patch.dict(os.environ, {"ROADMAP_CLAIM_RUN": session}), \
                mock.patch.object(ric, "open_pr_ids", lambda r, p: dict(prs or {})), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            code = ric.run(["INV", "--repo", str(repo), *args])
        return code, out.getvalue()

    def test_listing_skips_ids_open_prs_name(self):
        code, out = self.cli(self.a, prs={5: [11], 6: [12, 13]})
        self.assertEqual(code, 0)
        self.assertIn("up to INV-004; holes INV-003", out)
        self.assertIn("INV-006 named in open PR #12, #13", out)
        self.assertIn("Next free: INV-007", out)

    def test_second_run_gets_the_next_id_and_a_rerun_keeps_its_own(self):
        code, out = self.cli(self.a, "--claim", session="s-a")
        self.assertEqual((code, out.strip().splitlines()[-1]), (0, "CLAIMED INV-005"))
        code, out = self.cli(self.b, "--claim", session="s-b")
        self.assertEqual((code, out.strip().splitlines()[-1]), (0, "CLAIMED INV-006"))
        code, out = self.cli(self.a, "--claim", session="s-a")
        self.assertEqual(code, 0)
        self.assertIn("YOURS INV-005", out)

    def test_a_lost_race_moves_to_the_next_number(self):
        # Run b claims INV-005 after run a listed claims but before a pushed.
        real = ric.remote_claims
        calls = {"n": 0}

        def stale_first(repo, prefix):
            calls["n"] += 1
            return {} if calls["n"] == 1 else real(repo, prefix)

        self.cli(self.b, "--claim", session="s-b")
        with mock.patch.object(ric, "remote_claims", stale_first):
            code, out = self.cli(self.a, "--claim", session="s-a")
        self.assertEqual(code, 0)
        self.assertIn("INV-005 TAKEN", out)
        self.assertIn("CLAIMED INV-006", out)

    def test_github_unreadable_refuses_without_no_github(self):
        out = io.StringIO()
        with mock.patch.object(ric, "open_pr_ids", lambda r, p: None), \
                contextlib.redirect_stdout(out), contextlib.redirect_stderr(io.StringIO()):
            self.assertEqual(ric.run(["INV", "--repo", str(self.a)]), 3)
            self.assertEqual(ric.run(["INV", "--repo", str(self.a), "--no-github"]), 0)


if __name__ == "__main__":
    unittest.main()
