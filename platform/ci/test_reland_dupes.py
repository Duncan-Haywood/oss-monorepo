"""Tests for reland_dupes.py: which open PRs an open re-land carries."""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

from reland_dupes import relands_of, survivors  # noqa: E402


def pr(n, title):
    return {"number": n, "title": title}


class TestRelands(unittest.TestCase):
    def test_chain_resolves_to_open_end(self):
        # The 2026-12-03 shape: each run re-landed the previous re-land.
        prs = [
            pr(21275, "seller-books + cmmc: deploy red, retry empty Cloudflare lookups [deploy-red-retry]"),
            pr(21341, "seller-books + cmmc: deploy red; re-land #21275 [reland-21275]"),
            pr(21350, "seller-books + cmmc: deploy red; re-land #21341 [reland-21341]"),
            pr(21397, "seller-books + cmmc: deploy red; re-land #21350 [reland-21350]"),
        ]
        self.assertEqual(survivors(prs), {21275: 21397, 21341: 21397, 21350: 21397})

    def test_same_slug_counts(self):
        prs = [pr(10, "payapps: thing [lien-dates]"), pr(12, "payapps: thing again [lien-dates]")]
        self.assertEqual(survivors(prs), {10: 12})

    def test_reland_affix_dropped_from_slug(self):
        prs = [pr(10, "payapps: thing [lien-dates]"), pr(12, "payapps: thing [lien-dates-reland]")]
        self.assertEqual(survivors(prs), {10: 12})

    def test_number_prefix_does_not_match(self):
        # "#2120" must not match a title naming #21202.
        self.assertIsNone(relands_of(pr(2120, "x [a]"), [pr(21268, "re-land #21202 [b]")]))

    def test_older_pr_never_supersedes_newer(self):
        self.assertEqual(survivors([pr(5, "re-land #9 [a]"), pr(9, "y [b]")]), {})

    def test_newest_reland_wins(self):
        prs = [pr(1, "a [s]"), pr(2, "re-land #1 [t]"), pr(3, "re-land #1 [u]")]
        self.assertEqual(relands_of(prs[0], prs), 3)

    def test_unrelated_prs_untouched(self):
        self.assertEqual(survivors([pr(1, "a [s]"), pr(2, "b [t]")]), {})


if __name__ == "__main__":
    unittest.main()
