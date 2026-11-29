"""CII has one root for every kind, so the type code alone says credit or debit note (2026-11-29)."""

import unittest

from einvoice_preflight.formats import _cii_kind


class CiiKindTest(unittest.TestCase):
    def test_credit_note_codes(self) -> None:
        for code in ("381", "261", "396", "502", "503"):
            self.assertEqual(_cii_kind(code), "credit_note", code)

    def test_debit_note_and_invoices(self) -> None:
        self.assertEqual(_cii_kind("383"), "debit_note")
        for code in ("380", "384", "389", "", "999"):
            self.assertEqual(_cii_kind(code), "invoice", code)


if __name__ == "__main__":
    unittest.main()
