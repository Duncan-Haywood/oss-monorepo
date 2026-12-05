import json
import tempfile
import unittest
from pathlib import Path

from einvoice_preflight.cli import main

SELLER = {"id": "S1", "name": "Supplier GmbH", "vat_id": "DE136695976"}


def invoice(**over):
    base = {
        "invoice_number": "INV-1001", "issue_date": "2026-08-24", "currency": "EUR",
        "supplier": SELLER, "customer": {"id": "C1", "name": "Customer GmbH"},
        "lines": [{"description": "Work", "quantity": 2, "unit_price": 100, "tax_percent": 19, "net": 200}],
        "totals": {"net": 200, "tax": 38, "gross": 238},
    }
    base.update(over)
    return base


def credit(number, net, **over):
    tax = round(net * 19) / 100
    fields = dict(
        invoice_number=number, document_type="credit_note", original_invoice="INV-1001",
        lines=[{"description": "Credit", "quantity": 1, "unit_price": net, "tax_percent": 19, "net": net}],
        totals={"net": net, "tax": tax, "gross": net + tax},
    )
    fields.update(over)
    return invoice(**fields)


def rules(docs):
    with tempfile.TemporaryDirectory() as d:
        for n, doc in enumerate(docs):
            Path(d, f"f{n}.json").write_text(json.dumps(doc))
        import io, contextlib
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            main([d, "--format", "json"])
        data = json.loads(buf.getvalue())
        return [sorted(e["rule"] for e in r["errors"]) for r in sorted(data["reports"], key=lambda r: r["file"])]


class CreditLinkTest(unittest.TestCase):
    def test_partial_credit_clean(self):
        self.assertEqual(rules([invoice(), credit("CN-1", 100)]), [[], []])

    def test_over_credit(self):
        self.assertEqual(rules([invoice(), credit("CN-1", 150), credit("CN-2", 100)]), [[], ["INV-057"], ["INV-057"]])

    def test_exact_credit_ok(self):
        self.assertEqual(rules([invoice(), credit("CN-1", 150), credit("CN-2", 50)]), [[], [], []])

    def test_currency(self):
        self.assertEqual(rules([invoice(), credit("CN-1", 100, currency="USD")]), [[], ["INV-056"]])

    def test_other_seller(self):
        self.assertEqual(rules([invoice(), credit("CN-1", 100, supplier={"id": "S2", "name": "Other"})]), [[], ["INV-058"]])

    def test_original_not_in_batch(self):
        self.assertEqual(rules([credit("CN-1", 999), credit("CN-2", 5, original_invoice="INV-9")]), [[], []])


def run_file(doc, *fmt):
    """One file, not a directory: the CLI's exit code and its output."""
    import io, contextlib
    with tempfile.TemporaryDirectory() as d:
        path = Path(d, "cn.json")
        path.write_text(json.dumps(doc))
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = main([str(path), *fmt])
        return code, buf.getvalue()


def neg_credit(number, **over):
    """A credit note with every amount negated (quantity too; unit prices stay positive)."""
    fields = dict(
        lines=[{"description": "Credit", "quantity": -1, "unit_price": 100, "tax_percent": 19, "net": -100}],
        totals={"net": -100, "tax": -19, "gross": -119},
    )
    fields.update(over)
    return credit(number, 100, **fields)


NEG_INVOICE = dict(
    lines=[{"description": "Work", "quantity": -2, "unit_price": 100, "tax_percent": 19, "net": -200}],
    totals={"net": -200, "tax": -38, "gross": -238},
)


class NegatedCreditNoteTest(unittest.TestCase):
    """INV-066, as creditlink.mjs: a warning that lists the file but does not fail it."""

    def test_single_file_warns_and_passes(self):
        code, out = run_file(neg_credit("CN-1"), "--format", "json")
        data = json.loads(out)
        self.assertEqual(code, 0)
        self.assertEqual(data["status"], "pass")
        self.assertEqual(data["files_failed"], 0)
        found = [e for e in data["reports"][0]["errors"] if e["rule"] == "INV-066"]
        self.assertEqual([e["severity"] for e in found], ["warning"])

    def test_text_and_github_formats_say_warning(self):
        code, out = run_file(neg_credit("CN-1"))
        self.assertEqual(code, 0)
        self.assertIn("passed with 1 warning", out)
        self.assertIn("[INV-066] (warning)", out)
        code, out = run_file(neg_credit("CN-1"), "--format", "github")
        self.assertEqual(code, 0)
        self.assertTrue(out.startswith("::warning "), out)

    def test_in_a_batch(self):
        self.assertEqual(rules([invoice(), neg_credit("CN-1")]), [[], ["INV-066"]])

    def test_positive_credit_and_negative_invoice_are_not_warned(self):
        self.assertEqual(rules([credit("CN-1", 100), invoice(**NEG_INVOICE)]), [[], []])

    def test_reversing_a_negative_invoice_from_the_same_seller(self):
        self.assertEqual(rules([invoice(**NEG_INVOICE), neg_credit("CN-1")]), [[], []])
        other = invoice(**NEG_INVOICE, supplier={"id": "S2", "name": "Other Ltd"})
        self.assertEqual(rules([other, neg_credit("CN-1")]), [[], ["INV-058", "INV-066"]])

    def test_negative_due_from_prepayment_is_not_warned(self):
        prepaid = credit("CN-1", 100, totals={"net": 100, "tax": 19, "gross": 119, "prepaid": 200, "due": -81})
        self.assertEqual(rules([prepaid]), [[]])

    def test_a_blocking_finding_still_fails(self):
        code, _ = run_file(neg_credit("CN-1", currency="EURO"))
        self.assertEqual(code, 1)


if __name__ == "__main__":
    unittest.main()
