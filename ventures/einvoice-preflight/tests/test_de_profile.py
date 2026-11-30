"""INV-067 in the CLI: ZUGFeRD MINIMUM / BASIC WL between German businesses (de_profile.py)."""

import contextlib
import io
import json
import tempfile
import unittest
from pathlib import Path

from einvoice_preflight.cli import main
from einvoice_preflight.de_profile import inspect_german_einvoice_profile


def cii(guideline="urn:factur-x.eu:1p0:minimum", seller="DE", seller_vat="DE136695976", buyer="DE"):
    seller_addr = f"<ram:PostalTradeAddress><ram:CountryID>{seller}</ram:CountryID></ram:PostalTradeAddress>" if seller else ""
    seller_tax = f'<ram:SpecifiedTaxRegistration><ram:ID schemeID="VA">{seller_vat}</ram:ID></ram:SpecifiedTaxRegistration>' if seller_vat else ""
    buyer_addr = f"<ram:PostalTradeAddress><ram:CountryID>{buyer}</ram:CountryID></ram:PostalTradeAddress>" if buyer else ""
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<rsm:CrossIndustryInvoice xmlns:rsm="urn:un:unece:uncefact:data:standard:CrossIndustryInvoice:100"
  xmlns:ram="urn:un:unece:uncefact:data:standard:ReusableAggregateBusinessInformationEntity:100"
  xmlns:udt="urn:un:unece:uncefact:data:standard:UnqualifiedDataType:100">
  <rsm:ExchangedDocumentContext>
    <ram:GuidelineSpecifiedDocumentContextParameter><ram:ID>{guideline}</ram:ID></ram:GuidelineSpecifiedDocumentContextParameter>
  </rsm:ExchangedDocumentContext>
  <rsm:ExchangedDocument>
    <ram:ID>RE-2026-001</ram:ID>
    <ram:TypeCode>380</ram:TypeCode>
    <ram:IssueDateTime><udt:DateTimeString format="102">20261126</udt:DateTimeString></ram:IssueDateTime>
  </rsm:ExchangedDocument>
  <rsm:SupplyChainTradeTransaction>
    <ram:ApplicableHeaderTradeAgreement>
      <ram:SellerTradeParty><ram:Name>Beispiel Verkaeufer GmbH</ram:Name>{seller_addr}{seller_tax}</ram:SellerTradeParty>
      <ram:BuyerTradeParty><ram:Name>Beispiel Kaeufer GmbH</ram:Name>{buyer_addr}</ram:BuyerTradeParty>
    </ram:ApplicableHeaderTradeAgreement>
    <ram:ApplicableHeaderTradeDelivery/>
    <ram:ApplicableHeaderTradeSettlement>
      <ram:InvoiceCurrencyCode>EUR</ram:InvoiceCurrencyCode>
      <ram:SpecifiedTradeSettlementHeaderMonetarySummation>
        <ram:TaxBasisTotalAmount>100.00</ram:TaxBasisTotalAmount>
        <ram:TaxTotalAmount currencyID="EUR">19.00</ram:TaxTotalAmount>
        <ram:GrandTotalAmount>119.00</ram:GrandTotalAmount>
        <ram:DuePayableAmount>119.00</ram:DuePayableAmount>
      </ram:SpecifiedTradeSettlementHeaderMonetarySummation>
    </ram:ApplicableHeaderTradeSettlement>
  </rsm:SupplyChainTradeTransaction>
</rsm:CrossIndustryInvoice>
"""


def run(xml):
    with tempfile.TemporaryDirectory() as d:
        path = Path(d, "x.xml")
        path.write_text(xml, encoding="utf-8")
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            code = main([str(path), "--format", "json"])
        report = json.loads(buf.getvalue())["reports"][0]
        return code, [e for e in report["errors"] if e["rule"] == "INV-067"]


class GermanProfileTest(unittest.TestCase):
    def test_minimum_and_basicwl_warn(self):
        for guideline in ("urn:factur-x.eu:1p0:minimum", "urn:factur-x.eu:1p0:basicwl", "urn:zugferd.de:2p0:minimum"):
            _, found = run(cii(guideline=guideline))
            self.assertEqual(len(found), 1, guideline)
            self.assertEqual(found[0]["severity"], "warning")
            self.assertIn("sonstige Rechnung", found[0]["message"])
        self.assertIn("BASIC WL", run(cii(guideline="urn:factur-x.eu:1p0:basicwl"))[1][0]["message"])

    def test_no_warning_otherwise(self):
        self.assertEqual(run(cii(guideline="urn:cen.eu:en16931:2017"))[1], [])
        self.assertEqual(run(cii(guideline="urn:cen.eu:en16931:2017#compliant#urn:xeinkauf.de:kosit:xrechnung_3.0"))[1], [])
        self.assertEqual(run(cii(seller="FR", seller_vat="FR00000000000", buyer="FR"))[1], [])
        self.assertEqual(run(cii(buyer="AT"))[1], [])

    def test_absent_countries(self):
        self.assertEqual(len(run(cii(buyer=""))[1]), 1)
        self.assertEqual(len(run(cii(seller="", buyer=""))[1]), 1)  # the DE VAT prefix stands in
        spec = "urn:factur-x.eu:1p0:minimum"
        self.assertEqual(len(inspect_german_einvoice_profile({"specification_id": spec, "supplier": {"vat_id": "de 136 695 976"}, "customer": {}})), 1)
        self.assertEqual(inspect_german_einvoice_profile({"specification_id": spec, "supplier": {}, "customer": {}}), [])
        self.assertEqual(inspect_german_einvoice_profile({"specification_id": spec, "supplier": {"country": "DE"}, "customer": {"vat_id": "ATU12345678"}}), [])

    def test_warning_alone_does_not_fail_the_file(self):
        invoice = {
            "specification_id": "urn:factur-x.eu:1p0:basicwl",
            "invoice_number": "INV-1001", "issue_date": "2026-08-24", "currency": "EUR",
            "supplier": {"id": "S1", "name": "Supplier GmbH", "vat_id": "DE136695976"},
            "customer": {"id": "C1", "name": "Customer GmbH"},
            "lines": [{"description": "Work", "quantity": 2, "unit_price": 100, "tax_percent": 19, "net": 200}],
            "totals": {"net": 200, "tax": 38, "gross": 238},
        }
        with tempfile.TemporaryDirectory() as d:
            path = Path(d, "x.json")
            path.write_text(json.dumps(invoice), encoding="utf-8")
            buf = io.StringIO()
            with contextlib.redirect_stdout(buf):
                code = main([str(path), "--format", "json"])
        errors = json.loads(buf.getvalue())["reports"][0]["errors"]
        self.assertEqual([e["rule"] for e in errors], ["INV-067"])
        self.assertEqual(code, 0)


class LongPrologTest(unittest.TestCase):
    """FeRD's own ZUGFeRD 2.0/2.1 samples open with a licence comment of several KB (2026-11-30)."""

    COMMENT = "<!--Nutzungsrechte " + "x" * 6000 + " -->\n"

    def test_cii_after_a_long_comment_is_read(self):
        xml = cii().replace("?>\n", "?>\n" + self.COMMENT, 1)
        code, found = run(xml)
        self.assertEqual(len(found), 1)

    def test_doctype_after_a_long_comment_is_refused(self):
        from einvoice_preflight.formats import DocumentError, parse_bytes

        xml = cii().replace("?>\n", "?>\n" + self.COMMENT + '<!DOCTYPE x [<!ENTITY a "b">]>\n', 1)
        with self.assertRaises(DocumentError) as ctx:
            parse_bytes(xml.encode())
        self.assertIn("document type declaration", str(ctx.exception))

    def test_unterminated_prolog_is_refused(self):
        from einvoice_preflight.formats import DocumentError, parse_bytes

        with self.assertRaises(DocumentError):
            parse_bytes(("<?xml version='1.0'?>\n<!--" + "x" * 300000).encode())

    def test_embedded_attachment_sniffer_skips_the_comment(self):
        from einvoice_preflight.facturx import _looks_like_invoice_xml, xml_head

        xml = cii().replace("?>\n", "?>\n" + self.COMMENT, 1).encode()
        self.assertTrue(_looks_like_invoice_xml(xml))
        self.assertTrue(xml_head(b"\xef\xbb\xbf" + xml).startswith(b"<rsm:CrossIndustryInvoice"))


if __name__ == "__main__":
    unittest.main()
