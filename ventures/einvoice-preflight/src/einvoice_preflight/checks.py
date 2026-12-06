from __future__ import annotations

import re
from datetime import date
from decimal import Decimal, ROUND_HALF_UP, localcontext
from typing import Any

from .numbers import parse_decimal
from .xmlvalues import inspect_xml_values

from .adjustment import header_adjustment_net_delta, inspect_header_adjustments
from .bic import inspect_payment_bic
from .breakdown import inspect_tax_breakdown, stated_breakdown_tax
from .document import inspect_document_type
from .endpoint import inspect_line_schemed_ids, inspect_party_endpoint, inspect_party_identifiers
from .linenet import accepted_line_net, flat_tax_total, is_negative_invoice, expected_line_net, summed_line_net, tax_groups, tax_percent_of
from .iban import inspect_payment_iban
from .means import inspect_payment_means
from .period import inspect_invoice_period
from .reference import inspect_commercial_references
from .remittance import inspect_payment_remittance
from .de_profile import inspect_german_einvoice_profile
from .tax import inspect_german_vat_rates, inspect_tax_exemption
from .taxcurrency import inspect_accounting_currency_tax
from .lineext import inspect_line_extension
from .terms import inspect_payment_terms
from .vat import inspect_party_vat

# ISO 4217 codes the EN 16931 rules accept (BR-CL-04); the same list as currencies.mjs.
ISO_4217_CODES = frozenset("AED AFN ALL AMD AOA ARS AUD AWG AZN BAM BBD BDT BHD BIF BMD BND BOB BOV BRL BSD BTN BWP BYN BZD CAD CDF CHE CHF CHW CLF CLP CNH CNY COP COU CRC CUP CVE CZK DJF DKK DOP DZD EGP ERN ETB EUR FJD FKP GBP GEL GHS GIP GMD GNF GTQ GYD HKD HNL HTG HUF IDR ILS INR IQD IRR ISK JMD JOD JPY KES KGS KHR KMF KPW KRW KWD KYD KZT LAK LBP LKR LRD LSL LYD MAD MDL MGA MKD MMK MNT MOP MRU MUR MVR MWK MXN MXV MYR MZN NAD NGN NIO NOK NPR NZD OMR PAB PEN PGK PHP PKR PLN PYG QAR RON RSD RUB RWF SAR SBD SCR SDG SEK SGD SHP SLE SOS SRD SSP STN SVC SYP SZL THB TJS TMT TND TOP TRY TTD TWD TZS UAH UGX USD USN UYI UYU UYW UZS VES VED VND VUV WST XAF XAG XAU XBA XBB XBC XBD XCD XCG XDR XOF XPD XPF XPT XSU XTS XUA XXX YER ZAR ZMW ZWG".split())


def _money(value: Any) -> Decimal | None:
    result = _number(value)
    return result.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) if result is not None else None


def _number(value: Any) -> Decimal | None:
    """Parse a finite number without applying currency-specific rounding."""
    return parse_decimal(value)


def _iso_date(value: Any) -> date | None:
    """Accept the documented extended YYYY-MM-DD form only."""
    if not isinstance(value, str) or len(value) != 10 or value[4] != "-" or value[7] != "-":
        return None
    try:
        return date.fromisoformat(value)
    except ValueError:
        return None


def check_invoice(invoice: Any) -> list[dict[str, str]]:
    # Amounts are capped at 15 digits before the point when parsed, but a line's quantity times
    # price, summed over lines and rounded to cents, can need more than Decimal's
    # default 28 digits; quantize then raised InvalidOperation and the CLI crashed.
    with localcontext() as ctx:
        ctx.prec = 80
        return _check_invoice(invoice)


def _check_invoice(invoice: Any) -> list[dict[str, str]]:
    errors: list[dict[str, str]] = []

    def fail(rule: str, message: str, fix: str, path: str = "", severity: str | None = None) -> None:
        finding = {"rule": rule, "message": message, "fix": fix, "path": path}
        if severity:
            finding["severity"] = severity
        errors.append(finding)

    if not isinstance(invoice, dict):
        return [{"rule": "INV-001", "message": "Invoice must be a JSON object.", "fix": "Provide the invoice object at the document root.", "path": ""}]
    for field in ("invoice_number", "issue_date", "currency", "supplier", "customer", "lines", "totals"):
        if field not in invoice:
            fail("INV-001", f"Required field '{field}' is missing.", f"Add a '{field}' field.", f"/{field}")
    if not isinstance(invoice.get("invoice_number"), str) or not invoice.get("invoice_number", "").strip():
        fail("INV-002", "Invoice number is empty or not text.", "Provide a non-empty invoice number.", "/invoice_number")
    issue_date = _iso_date(invoice.get("issue_date"))
    if issue_date is None:
        fail("INV-003", "Issue date is not an ISO date.", "Use YYYY-MM-DD, for example 2026-08-24.", "/issue_date")
    if "due_date" in invoice and invoice.get("due_date") not in (None, ""):
        due_date = _iso_date(invoice["due_date"])
        if due_date is None:
            fail("INV-020", "Due date is not an ISO date.", "Use YYYY-MM-DD, for example 2026-09-23.", "/due_date")
        if due_date is not None and issue_date is not None and due_date < issue_date:
            fail("INV-021", "Due date is earlier than the issue date.", "Set due date to the issue date or a later date.", "/due_date")
    # ISO 4217 alpha-3 is three ASCII letters (BR-CL-04); str.isupper() let "E1R" and "ÉUR" through.
    if not isinstance(invoice.get("currency"), str) or not re.fullmatch(r"[A-Z]{3}", invoice["currency"]):
        fail("INV-004", "Currency is not a three-letter uppercase code.", "Use an ISO-style code such as EUR or GBP.", "/currency")
    elif invoice["currency"] not in ISO_4217_CODES:
        # Right shape, but not on the code list the official rules use (red team 2026-12-06; currencies.mjs).
        fail("INV-004", f'Currency "{invoice["currency"]}" is not an ISO 4217 code the EN 16931 rules accept (BR-CL-04).',
             "Use the current ISO 4217 code, for example EUR, GBP or USD (BGN is no longer accepted since Bulgaria adopted the euro; ANG became XCG).", "/currency")
    for party_name in ("supplier", "customer"):
        party = invoice.get(party_name)
        # BT-46 (buyer identifier) is optional in EN 16931. A parsed file may omit it when the buyer
        # is identified some other way (VAT id, legal registration, endpoint); a buyer known by name
        # alone, or a draft JSON invoice, still needs one.
        id_optional = (
            party_name == "customer" and isinstance(invoice.get("source_format"), str) and isinstance(party, dict)
            and bool(party.get("vat_id") or party.get("legal_id") or party.get("endpoint"))
        )
        if not id_optional and (not isinstance(party, dict) or not isinstance(party.get("id"), str) or not party.get("id", "").strip()):
            fail("INV-005", f"{party_name.title()} identifier is missing.", f"Add the {party_name} identifier from the source system.", f"/{party_name}/id")
        if not isinstance(party, dict) or not isinstance(party.get("name"), str) or not party.get("name", "").strip():
            fail("INV-006", f"{party_name.title()} name is missing.", f"Add the {party_name} name.", f"/{party_name}/name")
        if isinstance(party, dict):
            for finding in inspect_party_vat(party, party_name):
                fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
            for finding in inspect_party_endpoint(party, party_name):
                fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
            for finding in inspect_party_identifiers(party, party_name):
                fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    # BG-10 payee and BG-11 tax representative: Peppol's PEPPOL-COMMON id
    # contexts match their ids as they do the seller's and buyer's (checks.mjs).
    for key, label in (("payee_party", "Payee"), ("tax_representative", "Tax representative"), ("delivery_party", "Deliver-to party")):
        for finding in inspect_party_identifiers(invoice.get(key), key, label):
            fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    # BT-63, the tax representative's VAT number: INV-022/023 as for the seller
    # (checks.mjs, 2026-11-17). INV-064, R056-2's shape warning, stays silent here
    # as INV-061 does: the CLI has no warning severity.
    representative = invoice.get("tax_representative")
    if isinstance(representative, dict) and representative.get("vat_id") not in (None, ""):
        for finding in inspect_party_vat({"vat_id": representative["vat_id"]}, "tax_representative"):
            message = finding["message"].replace("Tax_Representative", "Tax representative", 1)
            fail(finding["rule"], message, finding["fix"], finding["path"])
    # INV-065 (2026-11-17): a value the reader trimmed a no-break space from
    # (xmlvalues.py; checks.mjs runs the same check).
    for finding in inspect_xml_values(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_payment_iban(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_payment_means(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_payment_terms(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_payment_bic(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_payment_remittance(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    # INV-067 (a warning, 2026-11-30): German MINIMUM / BASIC WL (de_profile.py, de-profile.mjs).
    # The CLI lists a warning without failing the file (cli.py, NON_BLOCKING).
    for finding in inspect_german_einvoice_profile(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"], finding["severity"])
    for finding in inspect_document_type(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_tax_exemption(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    # INV-078 (a warning, 2026-12-04): a German seller's S rate other than 7 or 19 (tax.py, tax.mjs).
    for finding in inspect_german_vat_rates(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"], finding["severity"])
    for finding in inspect_accounting_currency_tax(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_line_extension(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_tax_breakdown(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_invoice_period(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_commercial_references(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    for finding in inspect_header_adjustments(invoice):
        fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
    lines = invoice.get("lines")
    if not isinstance(lines, list) or not lines:
        fail("INV-007", "Invoice has no line items.", "Add at least one line item.", "/lines")
        lines = []
    expected_net = Decimal("0")
    # A line the totals cannot be summed from (INV-009/010/011) is reported once, on the line (checks.mjs).
    net_unreadable = tax_unreadable = False
    for index, line in enumerate(lines, 1):
        if not isinstance(line, dict):
            fail("INV-008", f"Line {index} is not an object.", "Provide description, quantity, unit_price, and tax_percent.", f"/lines/{index - 1}")
            continue
        for finding in inspect_line_schemed_ids(line, index - 1):
            fail(finding["rule"], finding["message"], finding["fix"], finding["path"])
        if not isinstance(line.get("description"), str) or not line.get("description", "").strip():
            fail("INV-008", f"Line {index} has no description.", "Add a human-readable line description.", f"/lines/{index - 1}/description")
        quantity, price, tax = _number(line.get("quantity")), _number(line.get("unit_price")), tax_percent_of(line)
        # A negative quantity is a returned or credited line, which EN 16931 allows.
        if quantity is None:
            fail("INV-009", f"Line {index} quantity is invalid.", "Use a numeric quantity; a credit line may be negative.", f"/lines/{index - 1}/quantity")
        if price is None or price < 0:
            fail("INV-010", f"Line {index} unit price is invalid.", "Use a non-negative numeric unit price.", f"/lines/{index - 1}/unit_price")
        if tax is None or tax < 0 or tax > 100:
            tax_unreadable = True
            fail("INV-011", f"Line {index} tax percentage is invalid.", "Use the tax percentage supplied by your authoritative source; this tool does not choose it.", f"/lines/{index - 1}/tax_percent")
        if quantity is None or price is None or price < 0:
            net_unreadable = tax_unreadable = True
        if quantity is not None and price is not None and price >= 0:
            supplied = _money(line.get("net"))
            line_net = accepted_line_net(line, supplied)
            expected_net += summed_line_net(line, invoice)
            if supplied is None or supplied != line_net:
                fail("INV-012", f"Line {index} net is missing or does not match quantity times unit price.", f"Set line net to {line_net} or correct the inputs.", f"/lines/{index - 1}/net")
    # VAT is worked out per rate on the summed taxable amount (EN 16931 BR-CO-17), not per line.
    groups, unattributed, _ = tax_groups(invoice)
    expected_tax = sum((g["tax"] for g in groups.values()), Decimal("0.00"))
    # Where lines state their own VAT (PINT Oman, BTOM-016), the tax total may be their sum per rate.
    line_tax_total = (
        sum((g["line_tax"] if g["line_tax"] is not None else g["tax"] for g in groups.values()), Decimal("0.00"))
        if any(g["line_tax"] is not None for g in groups.values()) else None
    )
    # Flat-amount taxes beside VAT (Malaysia's tourism tax) add their stated amount (checks.mjs).
    flat_tax = flat_tax_total(invoice)
    if flat_tax:
        expected_tax += flat_tax
        if line_tax_total is not None:
            line_tax_total += flat_tax
    expected_net = (expected_net + header_adjustment_net_delta(invoice)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    negative_invoice = is_negative_invoice(invoice)
    if expected_net < 0 and not negative_invoice:
        expected_net = Decimal("0.00")
    totals = invoice.get("totals")
    if not isinstance(totals, dict):
        totals = {}
    net, tax_total, gross = (_money(totals.get(key)) for key in ("net", "tax", "gross"))
    if net is None or (net < 0 and not negative_invoice):
        fail("INV-013", "Invoice net total is missing or invalid.", "Provide a non-negative numeric net total.", "/totals/net")
    elif net != expected_net and not net_unreadable:
        if invoice.get("adjustments"):
            fail("INV-014", "Invoice net total does not match line items after header allowances and charges.", f"Set net total to {expected_net} or correct the line items and adjustments.", "/totals/net")
        else:
            fail("INV-014", "Invoice net total does not match its line items.", f"Set net total to {expected_net} or correct the line items.", "/totals/net")
    # BT-110 is absent on an invoice with no VAT at all (category O, for one).
    tax_absent = totals.get("tax") in (None, "") and expected_tax == 0 and not unattributed
    if tax_absent:
        pass
    elif tax_total is None or (tax_total < 0 and not negative_invoice):
        fail("INV-015", "Invoice tax total is missing or invalid.", "Provide a non-negative numeric tax total.", "/totals/tax")
    elif not unattributed and not tax_unreadable and flat_tax is not None and tax_total != expected_tax and tax_total != line_tax_total and tax_total != stated_breakdown_tax(invoice):
        fail("INV-018", "Invoice tax total does not match its line tax percentages.", f"Set tax total to {expected_tax} or correct the line inputs.", "/totals/tax")
    if gross is None or (gross < 0 and not negative_invoice):
        fail("INV-016", "Invoice gross total is missing or invalid.", "Provide a non-negative numeric gross total.", "/totals/gross")
    elif net is not None and (tax_total is not None or tax_absent) and gross != net + (tax_total or Decimal("0")):
        fail("INV-017", "Gross total does not equal net plus tax.", f"Set gross total to {net + (tax_total or Decimal('0'))} or correct the totals.", "/totals/gross")
    prepaid = _optional_money(totals, "prepaid")
    due = _optional_money(totals, "due")
    # BT-114 (rounding) can be negative: BR-CO-16 is due = gross - prepaid + rounding.
    rounding = _money(totals.get("rounding")) if totals.get("rounding") not in (None, "") else None
    rounding_value = rounding if rounding is not None else Decimal("0")
    # When prepayments exceed the gross, EN 16931 allows a negative amount due
    # (a credit balance for the buyer) as long as the arithmetic is stated.
    # A negative prepaid amount is accepted only when the stated amount due works out from it.
    debit_balance = (
        gross is not None and prepaid is not None and prepaid < 0 and due is not None
        and due == (gross - prepaid + rounding_value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    )
    credit_balance = (
        gross is not None and gross >= 0 and prepaid is not None and prepaid > gross
        and due is not None
        and due == (gross - prepaid + rounding_value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    )
    if prepaid is not None:
        if prepaid < 0 and not debit_balance:
            fail("INV-028", "Prepaid amount is missing or invalid.", "Provide a non-negative numeric prepaid amount, or omit totals.prepaid.", "/totals/prepaid")
        elif gross is not None and gross >= 0 and prepaid > gross and not credit_balance:
            fail("INV-028", "Prepaid amount is greater than the invoice gross.", f"Set prepaid to at most {gross} or correct the totals.", "/totals/prepaid")
    if due is not None:
        if due < 0 and not credit_balance and not negative_invoice:
            fail("INV-029", "Amount due is missing or invalid.", "Provide a non-negative numeric amount due, or omit totals.due.", "/totals/due")
        elif gross is not None and (gross >= 0 or negative_invoice) and (prepaid is None or prepaid >= 0):
            applied = prepaid if prepaid is not None and prepaid >= 0 else Decimal("0")
            expected_due = (gross - applied + rounding_value).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
            if expected_due < 0 and not credit_balance and not negative_invoice:
                expected_due = Decimal("0.00")
            if due != expected_due:
                fail("INV-029", "Amount due does not equal gross minus prepaid.", f"Set amount due to {expected_due} or correct prepaid and gross.", "/totals/due")
    return errors


def _optional_money(totals: dict[str, Any], key: str) -> Decimal | None:
    """Parse an optional money field. Missing or blank is None; unparseable is -1."""
    if key not in totals or totals.get(key) in (None, ""):
        return None
    parsed = _money(totals.get(key))
    return parsed if parsed is not None else Decimal("-1")
