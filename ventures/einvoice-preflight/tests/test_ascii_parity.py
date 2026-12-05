"""Red team 2026-12-01: Python mirrors must read only ASCII digits and letters.

The JS checkers strip with /[^A-Z0-9]/ and match /^\\d+$/, which are ASCII
only. Python's str.isalnum()/isdigit() also accept superscripts ("²"),
fullwidth ("３") and Arabic-Indic ("٣") characters, so the two editions
disagreed, and int("²") raised ValueError: a BIC of "12345678²" or
terms_days of "²" crashed check_invoice instead of returning findings.
"""

import copy
import json
import unittest
from pathlib import Path

from einvoice_preflight.bic import classify_provider_id, normalize_bic
from einvoice_preflight.checks import check_invoice
from einvoice_preflight.iban import normalize_iban
from einvoice_preflight.remittance import normalize_remittance
from einvoice_preflight.terms import parse_terms_days

ROOT = Path(__file__).resolve().parents[1]
NON_ASCII = ["²", "３", "٣", "Ⅻ", "é"]


class NormalizerAsciiParityTest(unittest.TestCase):
    def test_normalizers_drop_non_ascii_like_js(self):
        for normalize in (normalize_bic, normalize_iban, normalize_remittance):
            for ch in NON_ASCII:
                self.assertEqual(normalize(f"AB{ch}12"), "AB12", f"{normalize.__name__} {ch!r}")
                self.assertIsNone(normalize(ch), f"{normalize.__name__} {ch!r}")

    def test_unicode_digits_are_not_a_clearing_code(self):
        # JS classifyProviderId returns "unknown" for these.
        self.assertEqual(classify_provider_id("１２３４５６７８９"), "unknown")
        self.assertEqual(classify_provider_id("٠٢١٠٠٠٠٢١"), "unknown")

    def test_terms_days_reads_ascii_digits_only(self):
        for value in ("²", "３０", "٣٠"):
            self.assertIsNone(parse_terms_days(value), repr(value))
        self.assertEqual(parse_terms_days(" 30 "), 30)

    def test_terms_days_past_float_range_is_rejected_like_js(self):
        # JS Number("1".repeat(5000)) is Infinity, so parseTermsDays returns null;
        # Python's int() raised ValueError past 4300 digits.
        self.assertIsNone(parse_terms_days("1" * 5000))
        self.assertIsNone(parse_terms_days("9" * 400))
        self.assertEqual(parse_terms_days("9" * 300), int("9" * 300))

    def test_hostile_text_in_any_field_never_crashes(self):
        # Every leaf of the sample invoice (plus optional payment, period, tax
        # currency and line fields) gets each value; check_invoice must return
        # findings, never raise. Found terms.py and bic.py crashes on 2026-12-01.
        base = json.loads((ROOT / "examples" / "draft-invoice.json").read_text())
        base["payment"].update({"terms_days": 30, "reference": "RF18539007547034", "means_code": "58"})
        base["buyer"]["vat_id"] = "FR40303265045"
        base["period"] = {"start": "2026-10-01", "end": "2026-10-31"}
        base["tax_currency"] = "EUR"
        base["lines"][0].update({"discount": 1, "charge": 1, "period": {"start": "2026-10-01", "end": "2026-10-31"}})
        hostile = ["²", "12345678²", "３０", "٣٠", "DE02²", "1" * 5000, "99999999999", "NaN", "Infinity", "1e400", "-0", ""]

        def leaves(node, path=()):
            if isinstance(node, dict):
                for key, value in node.items():
                    yield from leaves(value, path + (key,))
            elif isinstance(node, list):
                for index, value in enumerate(node):
                    yield from leaves(value, path + (index,))
            else:
                yield path

        for path in list(leaves(base)):
            for value in hostile:
                doc = copy.deepcopy(base)
                target = doc
                for key in path[:-1]:
                    target = target[key]
                target[path[-1]] = value
                try:
                    result = check_invoice(doc)
                except Exception as error:  # noqa: BLE001 - the point is that nothing raises
                    self.fail(f"{'/'.join(map(str, path))} = {value[:20]!r}: {type(error).__name__}: {error}")
                self.assertIsInstance(result, list)

if __name__ == "__main__":
    unittest.main()
