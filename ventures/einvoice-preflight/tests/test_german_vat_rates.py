"""INV-078 in the Python CLI: a German seller's standard-rated rate other than 7 or 19.

The browser's tax.mjs gained INV-078 on 2026-12-02 (steuersaetze-bench.mjs) and the CLI did not:
`einvoice-preflight check` passed a German invoice taxed at 0.07, 5 or 12.66 % with no word. The
last test runs tax.mjs itself under Node on the same inputs, so a one-sided edit fails here.
"""

import contextlib
import io
import json
import shutil
import subprocess
import tempfile
import unittest
from pathlib import Path

from einvoice_preflight.checks import check_invoice
from einvoice_preflight.cli import main
from einvoice_preflight.tax import inspect_german_vat_rates

ROOT = Path(__file__).resolve().parents[1]


def _invoice(rates=(7, 19), **overrides):
    invoice = {
        "invoice_number": "RE-1",
        "issue_date": "2026-11-20",
        "currency": "EUR",
        "supplier": {"name": "Buchhandlung GmbH", "country": "DE", "vat_id": "DE123456789"},
        "customer": {"name": "Kunde GmbH", "country": "DE"},
        "lines": [
            {"description": f"Item {i}", "quantity": 1, "unit_price": 100, "net": 100,
             "tax_category": "S", "tax_percent": rate}
            for i, rate in enumerate(rates)
        ],
    }
    invoice.update(overrides)
    return invoice


CASES = [
    _invoice(),
    _invoice(rates=(0.07, 19)),
    _invoice(rates=(5, 19)),
    _invoice(rates=(12.66,)),
    _invoice(rates=("16.00", 5), delivery_date="2020-09-01"),
    _invoice(rates=(16,), issue_date="2021-01-04"),
    _invoice(rates=(5, 5.0, "5")),
    _invoice(rates=(20,), supplier={"name": "SARL", "country": "FR"}),
    _invoice(rates=(20,), supplier={"name": "No country", "vat_id": "de 123 456 789"}),
    _invoice(rates=(20,), supplier=None, seller={"country": " de "}),
    _invoice(rates=(0.19,), tax_breakdown=[{"tax_category": "S", "tax_percent": 0.19}]),
    _invoice(rates=(0, -3, "abc", None)),
    {**_invoice(), "lines": [{"tax_category": "Z", "tax_percent": 3}, {"tax_category": "s", "tax_percent": 3}]},
]


class GermanVatRatesTest(unittest.TestCase):
    def test_german_rates_pass(self):
        self.assertEqual(inspect_german_vat_rates(_invoice()), [])
        self.assertEqual(inspect_german_vat_rates(_invoice(rates=("19.00", "7.0"))), [])

    def test_fraction_named_as_fraction(self):
        [finding] = inspect_german_vat_rates(_invoice(rates=(0.07, 19)))
        self.assertEqual(finding["rule"], "INV-078")
        self.assertEqual(finding["severity"], "warning")
        self.assertEqual(finding["path"], "/lines/0/tax_percent")
        self.assertIn("looks like 7 % written as a fraction", finding["message"])
        self.assertIn("(7, not 0.07)", finding["fix"])

    def test_rate_germany_does_not_have(self):
        [finding] = inspect_german_vat_rates(_invoice(rates=(19, 12.66)))
        self.assertIn("The VAT rate 12.66 % on a standard-rated (S) item is not a German rate (19 % or 7 %)", finding["message"])

    def test_2020_cut_allows_16_and_5_by_supply_date(self):
        self.assertEqual(inspect_german_vat_rates(_invoice(rates=(16, 5), delivery_date="2020-12-31")), [])
        self.assertEqual(len(inspect_german_vat_rates(_invoice(rates=(16, 5), issue_date="2021-01-01"))), 2)

    def test_one_finding_per_distinct_rate(self):
        self.assertEqual(len(inspect_german_vat_rates(_invoice(rates=(5, "5.00", 5.0)))), 1)

    def test_only_german_sellers(self):
        self.assertEqual(inspect_german_vat_rates(_invoice(rates=(20,), supplier={"country": "FR"})), [])
        self.assertEqual(len(inspect_german_vat_rates(_invoice(rates=(20,), supplier={"vat_id": "DE 123456789"}))), 1)
        self.assertEqual(inspect_german_vat_rates(_invoice(rates=(20,), supplier={"vat_id": "ATU12345678"})), [])
        self.assertEqual(inspect_german_vat_rates("not an invoice"), [])

    def test_check_invoice_lists_it_and_cli_still_passes(self):
        invoice = _invoice(
            rates=(5,),
            supplier={"id": "S1", "name": "Buchhandlung GmbH", "country": "DE"},
            customer={"id": "C1", "name": "Kunde GmbH", "country": "DE"},
            totals={"net": 100, "tax": 5, "gross": 105},
        )
        self.assertIn("INV-078", [f["rule"] for f in check_invoice(invoice)])
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "invoice.json"
            path.write_text(json.dumps(invoice), encoding="utf-8")
            out = io.StringIO()
            with contextlib.redirect_stdout(out):
                code = main([str(path)])
        self.assertIn("[INV-078] (warning) The VAT rate 5 %", out.getvalue())
        self.assertEqual(code, 0, out.getvalue())

    @unittest.skipUnless(shutil.which("node"), "node is not installed")
    def test_matches_tax_mjs_word_for_word(self):
        script = (
            "import { inspectGermanVatRates } from './tax.mjs';"
            "let s='';process.stdin.on('data',d=>s+=d).on('end',()=>"
            "console.log(JSON.stringify(JSON.parse(s).map(inspectGermanVatRates))));"
        )
        result = subprocess.run(
            ["node", "--input-type=module", "-e", script],
            input=json.dumps(CASES), capture_output=True, text=True, cwd=ROOT, check=True, timeout=60,
        )
        js = json.loads(result.stdout)
        py = [inspect_german_vat_rates(case) for case in CASES]
        self.assertTrue(any(js), "the cases should trigger INV-078 somewhere")
        self.assertEqual(py, js)


if __name__ == "__main__":
    unittest.main()
