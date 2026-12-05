import unittest

import check_irs_table_figures as c

HOH_OK = "hoh: [[17700, 0.10], [67450, 0.12], [105700, 0.22], [201750, 0.24], [256200, 0.32], [640600, 0.35]]"
SINGLE_OK = "single: [[12400, 0.10], [50400, 0.12], [105700, 0.22], [201775, 0.24], [256225, 0.32], [640600, 0.35]]"


SB_2025 = """single: { std: D(15750), b: [[D(11925), 0.1], [D(48475), 0.12], [D(103350), 0.22], [D(197300), 0.24],
  [D(250525), 0.32], [D(626350), 0.35], [Infinity, 0.37]] },
hoh: { std: D(23625), b: [[D(17000), 0.1], [D(64850), 0.12], [D(103350), 0.22], [D(197300), 0.24],
  [D(250500), 0.32], [D(626350), 0.35], [Infinity, 0.37]] },"""


class WholeTables(unittest.TestCase):
    def test_pinned_tables_pass_in_every_spelling(self):
        self.assertEqual(c.check_whole_tables(SB_2025), [])
        cents = "[[1240000, 0.1], [5040000, 0.12], [10570000, 0.22], [20177500, 0.24], [25622500, 0.32], [64060000, 0.35], [Infinity, 0.37]]"
        self.assertEqual(c.check_whole_tables(cents), [])
        under = "[[12_400, 0.10], [50_400, 0.12], [105_700, 0.22], [201_775, 0.24], [256_225, 0.32], [640_600, 0.35], [Infinity, 0.37]]"
        self.assertEqual(c.check_whole_tables(under), [])

    def test_one_cent_slip_the_presence_test_misses_is_caught(self):
        """The 2026-11-29 seller-books mutant: 626,350 is still in the file (hoh), so check_text sees nothing."""
        bad = SB_2025.replace("D(626350), 0.35], [Infinity, 0.37]] },\nhoh", "D(626351), 0.35], [Infinity, 0.37]] },\nhoh")
        self.assertNotEqual(bad, SB_2025)
        self.assertEqual(c.check_text(bad), [])
        found = c.check_whole_tables(bad)
        self.assertEqual([f["bounds"][-1] for f in found], [626351])
        self.assertEqual(found[0]["line"], 1)

    def test_other_rate_schedules_are_left_alone(self):
        trust = "[[3300, 0.10], [11700, 0.24], [16000, 0.35], [Infinity, 0.37]]"
        self.assertEqual(c.check_whole_tables(trust), [])


class CheckText(unittest.TestCase):
    def test_correct_tables_pass(self):
        self.assertEqual(c.check_text(SINGLE_OK + "\n" + HOH_OK), [])

    def test_row_copied_across_tables_is_flagged(self):
        bad = HOH_OK.replace("201750", "201775")
        found = c.check_text(SINGLE_OK + "\n" + bad)
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0]["irs"], 201750)
        self.assertEqual(found[0]["from_other_table"], [201775])

    def test_single_table_alone_is_not_a_broken_hoh_table(self):
        self.assertEqual(c.check_text(SINGLE_OK), [])

    def test_typo_in_single_table_is_flagged(self):
        found = c.check_text(SINGLE_OK.replace("256225", "256252"))
        self.assertTrue(any(f["irs"] == 256225 and f["file_has"] == [256252] for f in found))

    def test_fast_number_pattern_matches_num(self):
        """NUM_FAST finds NUM's matches: same numbers, same order, on edge cases and random strings."""
        import random

        def slow(t):
            return [m.group(1) for m in c.NUM.finditer(t)]

        def fast(t):
            return [m.group().lstrip("$") for m in c.NUM_FAST.finditer(t)]

        cases = ["$201,750", "a$201,750", ".201750", "$$201750", "1234567890", "12,345,678 and 12_345",
                 "x 1234, 5678.", "201,75", "$1,000x", "(98900)", "1234", "$1234", "\u0663\u0664\u0665\u0666"]
        for t in cases:
            self.assertEqual(fast(t), slow(t), t)
        rng = random.Random(20261120)
        alphabet = "0123456789$,_.a -\n"
        for _ in range(20000):
            t = "".join(rng.choice(alphabet) for _ in range(rng.randint(0, 30)))
            self.assertEqual(fast(t), slow(t), repr(t))

    def test_formats_and_cents(self):
        self.assertTrue({201750, 201775, 24150}.issubset(c.numbers("$201,750 201_775 2415000")))

    def test_far_number_is_a_different_rule_not_a_typo(self):
        # 200,000 (the additional Medicare threshold) is not a near miss of 201,750.
        self.assertEqual(c.check_text(HOH_OK.replace("201750", "200000")), [])


if __name__ == "__main__":
    unittest.main()
