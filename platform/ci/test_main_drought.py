import os
import sys
import unittest
from unittest import mock

sys.path.insert(0, os.path.dirname(__file__))

import main_drought as md  # noqa: E402

FREEZE_START = 1796181979  # 2026-12-02 03:26:19 UTC, the last merge before the 91 h freeze
LAST = (FREEZE_START, "a" * 40, "cmmc (bet #4): re-land PR #21218")


class DroughtLine(unittest.TestCase):
    def test_quiet_hour_is_not_a_freeze(self):
        self.assertIsNone(md.drought_line(FREEZE_START + 3600, LAST))

    def test_the_real_freeze_is_reported(self):
        line = md.drought_line(FREEZE_START + 91 * 3600, LAST)
        self.assertTrue(line.startswith("MAIN FROZEN: nothing has merged to main for 91 h"))
        self.assertIn("2026-12-02 03:26 UTC", line)
        self.assertIn("land_pr.py checks", line)
        self.assertIn("do not re-land", line)

    def test_threshold_is_configurable(self):
        self.assertIsNone(md.drought_line(FREEZE_START + 5400, LAST, hours=2))
        self.assertIsNotNone(md.drought_line(FREEZE_START + 5400, LAST, hours=1))

    def test_long_subject_is_cut(self):
        line = md.drought_line(FREEZE_START + 3 * 3600, (FREEZE_START, "b" * 40, "x" * 200))
        self.assertIn("x" * 77 + "...", line)
        self.assertNotIn("x" * 78, line)


class Check(unittest.TestCase):
    def test_unreadable_main_says_nothing(self):
        with mock.patch.object(md, "last_merge", return_value=None):
            self.assertIsNone(md.check(now=FREEZE_START))

    def test_stale_clone_is_refreshed_before_reporting(self):
        fresh = (FREEZE_START + 90 * 3600, "c" * 40, "newer merge")
        with mock.patch.object(md, "last_merge", side_effect=[LAST, fresh]), \
                mock.patch.object(md, "remote_main_sha", return_value="c" * 40), \
                mock.patch.object(md, "refresh_main") as refresh:
            self.assertIsNone(md.check(now=FREEZE_START + 91 * 3600))
            refresh.assert_called_once()

    def test_failed_refresh_of_a_moved_main_is_not_a_freeze(self):
        with mock.patch.object(md, "last_merge", side_effect=[LAST, LAST]), \
                mock.patch.object(md, "remote_main_sha", return_value="d" * 40), \
                mock.patch.object(md, "refresh_main"):
            self.assertIsNone(md.check(now=FREEZE_START + 91 * 3600))

    def test_remote_at_same_tip_confirms_freeze(self):
        with mock.patch.object(md, "last_merge", return_value=LAST), \
                mock.patch.object(md, "remote_main_sha", return_value=LAST[1]), \
                mock.patch.object(md, "refresh_main") as refresh:
            self.assertIn("MAIN FROZEN", md.check(now=FREEZE_START + 91 * 3600))
            refresh.assert_not_called()

    def test_main_exit_codes(self):
        with mock.patch.object(md, "check", return_value=None):
            self.assertEqual(md.main([]), 0)
        with mock.patch.object(md, "check", return_value="MAIN FROZEN: x"), \
                mock.patch("builtins.print"):
            self.assertEqual(md.main(["--no-fetch"]), md.EXIT_FROZEN)


if __name__ == "__main__":
    unittest.main()
