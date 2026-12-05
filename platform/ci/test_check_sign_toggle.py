import unittest

import check_sign_toggle as c

# The shape payapps, seller-books and ~35 free tools shipped before 2026-12-05.
BUGGY_ONE_LINE = '''
  if (/^\\(.*\\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith("-")) { neg = !neg; s = s.slice(1); }
'''
BUGGY_BLOCK = '''
  if (x.startsWith("-")) {
    neg = !neg;
    x = x.slice(1);
  }
'''
FIXED = '''
  if (s.startsWith("-")) { if (neg) return null; neg = true; s = s.slice(1); }
'''


class SignToggle(unittest.TestCase):
    def test_flags_a_one_line_toggle(self):
        self.assertEqual(c.hits_in(BUGGY_ONE_LINE), [3])

    def test_flags_a_block_toggle(self):
        self.assertEqual(c.hits_in(BUGGY_BLOCK), [3])

    def test_flags_a_trailing_minus(self):
        self.assertTrue(c.hits_in('if (/-$/.test(s)) { negative = !negative; }'))

    def test_the_fix_passes(self):
        self.assertEqual(c.hits_in(FIXED), [])

    def test_debit_suffix_and_sudoers_negation_pass(self):
        self.assertEqual(c.hits_in('if (/\\bDR\\b\\s*$/i.test(s)) { neg = !neg; }'), [])
        self.assertEqual(c.hits_in('while (item.startsWith("!")) { neg = !neg; }'), [])

    def test_the_tree_matches_the_ratchet(self):
        self.assertEqual(c.main(), 0)

    def test_fixed_products_stay_fixed(self):
        found = c.scan()
        for rel in found:
            self.assertFalse(rel.startswith(("ventures/payapps/", "ventures/seller-books/")), rel)


if __name__ == "__main__":
    unittest.main()
