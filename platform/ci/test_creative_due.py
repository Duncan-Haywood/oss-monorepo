"""Tests for creative_due.py: (cd platform/ci && python3 -m unittest test_creative_due)"""
import datetime as dt
import io
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import creative_due as due  # noqa: E402


def write(root, rel, text):
    p = root / rel
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(text)


class DueTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.root = Path(self.tmp.name)
        hh = "ventures/hearth-and-horizon/stories"
        write(self.root, f"{hh}/a.md", "---\ntitle: A\nshelf: hearth-and-horizon\npublished: 2026-11-15\n---\nx\n")
        write(self.root, f"{hh}/b.md", "---\ntitle: B\nshelf: hearth-and-horizon\npublished: 2026-11-14\n---\nx\n")
        write(self.root, f"{hh}/c.md", "---\ntitle: C\nshelf: little-lamps\npublished: 2026-11-15\n---\nx\n")
        write(self.root, f"{hh}/d.md", "---\ntitle: D\nshelf: for-other-minds\npublished: 2026-11-10\n---\nx\n")
        write(self.root, f"{hh}/bad.md", "no front matter\n")
        write(self.root, "ventures/saints-by-candlelight/episodes/001-x.md",
              "---\nnumber: 1\npublished: \"2026-11-15\"\n---\nx\n")
        write(self.root, "docs/podcast/2026-11-01-p.md", "---\ntitle: P\ndate: 2026-11-01\n---\nx\n")

    def tearDown(self):
        self.tmp.cleanup()

    def test_dates_by_shelf_field(self):
        d = due.shelf_dates(self.root)
        self.assertEqual(len(d["hearth-and-horizon"]), 2)
        self.assertEqual(d["saints-by-candlelight"], [dt.date(2026, 11, 15)])
        self.assertEqual(d["writing-podcast"], [dt.date(2026, 11, 1)])

    def test_rank_oldest_first_then_fewest_this_week(self):
        rows = due.rank(due.shelf_dates(self.root), dt.date(2026, 11, 15))
        self.assertEqual([r["shelf"] for r in rows],
                         ["writing-podcast", "for-other-minds", "little-lamps",
                          "saints-by-candlelight", "hearth-and-horizon"])
        self.assertEqual(rows[1]["days_since"], 5)

    def test_audio_only_shelf_skipped_over_cap(self):
        rows = due.rank(due.shelf_dates(self.root), dt.date(2026, 11, 15))
        self.assertEqual(due.due_shelf(rows, due.AUDIO_CAP_MB), "for-other-minds")
        self.assertEqual(due.due_shelf(rows, due.AUDIO_CAP_MB - 1), "writing-podcast")

    def test_empty_shelf_is_most_due(self):
        rows = due.rank({"x": [], "y": [dt.date(2026, 1, 1)]}, dt.date(2026, 11, 15))
        self.assertEqual(rows[0]["shelf"], "x")

    def test_main_prints_due_then_and_audio(self):
        out = io.StringIO()
        with redirect_stdout(out):
            due.main(["--root", str(self.root), "--today", "2026-11-15", "--seed", "s", "--no-open-prs"])
        text = out.getvalue()
        first = due.draw(due.rank(due.shelf_dates(self.root), dt.date(2026, 11, 15)), 0, "s")[0][0]
        self.assertIn(f"due: {first} ", text)
        self.assertIn("then: ", text)
        self.assertIn("audio: 0 MB of 400 MB cap (new audio fits)", text)
        self.assertIn("post front matter: title <= 110 chars, description 60 to 160", text)

    def tied(self):
        # Four shelves all with a piece today, like 2026-11-15 (29/31/48/76 this week).
        return due.rank({"a": [dt.date(2026, 11, 15)] * 29, "b": [dt.date(2026, 11, 15)] * 31,
                         "c": [dt.date(2026, 11, 15)] * 48, "d": [dt.date(2026, 11, 15)] * 76},
                        dt.date(2026, 11, 15))

    def test_same_seed_same_order_and_every_shelf_once(self):
        rows = self.tied()
        self.assertEqual(due.draw(rows, 0, "session-x"), due.draw(rows, 0, "session-x"))
        self.assertEqual(sorted(s for s, _ in due.draw(rows, 0, "session-x")), ["a", "b", "c", "d"])
        self.assertAlmostEqual(sum(c for _, c in due.draw(rows, 0, "q")), 1.0)

    def test_tied_shelves_spread_across_sessions(self):
        # The fault this fixes: every concurrent session drew the same shelf.
        firsts = [due.draw(self.tied(), 0, f"s{i}")[0][0] for i in range(400)]
        counts = {s: firsts.count(s) for s in "abcd"}
        self.assertTrue(all(counts.values()), counts)
        self.assertLess(max(counts.values()), 200, counts)
        self.assertGreater(counts["a"], counts["d"], counts)

    def test_shelf_days_behind_almost_always_wins(self):
        rows = due.rank({"old": [dt.date(2026, 11, 10)] * 3, "new": [dt.date(2026, 11, 15)] * 20},
                        dt.date(2026, 11, 15))
        firsts = [due.draw(rows, 0, f"s{i}")[0][0] for i in range(200)]
        self.assertGreater(firsts.count("old"), 190)

    def test_audio_only_shelf_never_drawn_over_cap(self):
        rows = due.rank(due.shelf_dates(self.root), dt.date(2026, 11, 15))
        for i in range(50):
            self.assertNotIn("writing-podcast", [s for s, _ in due.draw(rows, due.AUDIO_CAP_MB, f"s{i}")])

    def test_seed_defaults_to_session_id(self):
        import os
        from unittest import mock
        with mock.patch.dict(os.environ, {"CLAUDE_CODE_SESSION_ID": "abc"}):
            self.assertEqual(due.session_seed(None), "abc")
            self.assertEqual(due.session_seed("given"), "given")


class OpenPrTest(unittest.TestCase):
    # Titles from main's git log and the open list, 2026-12-06.
    TITLES = [
        "hearth-and-horizon (Little Lamps): Aidan and the Horse He Gave Away [aidan-and-the-horse-he-gave-away]",
        "hearth-and-horizon (Little Lamps): Damasus and the Letters in the Stone [damasus]",
        "hearth-and-horizon (For Other Minds): Five and a Half Metres a Second [x]",
        "hearth-and-horizon: Six Small Rinses, perchlorate washing on Mars, 2141 [six-small-rinses]",
        "saints-by-candlelight: episode 194, Lucy and the Lamp on the Road to Catania (re-land of #21464) [reland-21464]",
        "hearth-and-horizon: revision pass, 42 slips in the first eight science fiction stories [hh-revision]",
        "hearth-and-horizon: land the story queue, 17 PRs via merge_main.mjs [reland-21668]",
        "hearth-and-horizon: re-land eight stalled creative PRs (7 For Other Minds stories + revision pass) [reland-21302]",
        "cmmc (bet #4): keep every supplier performance review [supplier-review-history]",
        "process: stalled_prs lists cancelled-only heads [stalled-cancelled]",
    ]

    def test_titles_map_to_shelves(self):
        self.assertEqual(due.pending_by_shelf(self.TITLES),
                         {"little-lamps": 2, "for-other-minds": 2, "hearth-and-horizon": 1, "saints-by-candlelight": 1})

    def test_open_piece_counts_as_published_today(self):
        today = dt.date(2026, 12, 6)
        dates = {"little-lamps": [dt.date(2026, 12, 1)], "for-other-minds": [dt.date(2026, 12, 1)]}
        rows = due.rank(dates, today, {"little-lamps": 3})
        lamps = next(r for r in rows if r["shelf"] == "little-lamps")
        self.assertEqual((lamps["days_since"], lamps["last_7_days"], lamps["open_prs"]), (0, 4, 3))
        self.assertEqual(rows[0]["shelf"], "for-other-minds")
        self.assertLess(due.weight(lamps), due.weight(rows[0]) / 10)

    def test_api_failure_is_none_and_forks_are_skipped(self):
        def boom(*a, **k):
            raise OSError("refused")
        self.assertIsNone(due.open_pr_titles(opener=boom))

        class R(io.BytesIO):
            def __enter__(self):
                return self

            def __exit__(self, *a):
                return False
        import json
        page = [{"title": "hearth-and-horizon: A", "head": {"repo": {"full_name": "Duncan-Haywood/oss-monorepo"}}},
                {"title": "hearth-and-horizon: B", "head": {"repo": {"full_name": "someone/fork"}}},
                {"title": "hearth-and-horizon: C", "head": {"repo": None}}]
        self.assertEqual(due.open_pr_titles(opener=lambda *a, **k: R(json.dumps(page).encode())),
                         ["hearth-and-horizon: A"])


if __name__ == "__main__":
    unittest.main()
