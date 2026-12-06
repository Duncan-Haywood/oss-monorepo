"""Offline 0% / exemption-category tax-reason observations.

A zero-rated or exempt line without a reason or reason code is a common
ERP export mistake. Peppol and many EN 16931 CIUS then reject the file
after the bookkeeper already sent it. This is a document-shape check, not
a tax-law determination and not a claim that 0% is legally correct.
Findings never repeat the reason text or category code.
"""

from __future__ import annotations

import re
from decimal import ROUND_HALF_UP, Decimal
from typing import Any

from .numbers import parse_decimal

# UNECE 5305 / Peppol categories that require an exemption reason (text or
# code) when they appear on a line. S / H / AA stay out — they are taxed.
_EXEMPT_CATEGORIES = frozenset({"E", "AE", "K", "G", "O", "Z"})


def normalize_tax_category(value: Any) -> str | None:
    """Uppercase a tax-category ID. Empty or non-text becomes None."""
    if not isinstance(value, str):
        return None
    compact = value.strip().upper()
    return compact or None


def looks_like_exemption_category(value: Any) -> bool:
    """True when the value is a known exempt / zero-rated category ID."""
    category = normalize_tax_category(value)
    return category is not None and category in _EXEMPT_CATEGORIES


def inspect_tax_exemption(invoice: dict[str, Any]) -> list[dict[str, str]]:
    """Return INV-035 / INV-036 observations for 0% and exempt lines."""
    if not isinstance(invoice, dict):
        return []
    findings: list[dict[str, str]] = []
    document_ok = _usable_reason(invoice.get("tax_exemption_reason")) or _usable_reason_code(
        invoice.get("tax_exemption_reason_code")
    )
    findings.extend(_explicit_empty(invoice, "tax_exemption_reason", "/tax_exemption_reason"))
    findings.extend(_explicit_empty(invoice, "tax_exemption_reason_code", "/tax_exemption_reason_code"))

    lines = invoice.get("lines")
    if not isinstance(lines, list):
        return findings
    for index, line in enumerate(lines):
        if not isinstance(line, dict):
            continue
        path_reason = f"/lines/{index}/tax_reason"
        path_code = f"/lines/{index}/tax_reason_code"
        findings.extend(_explicit_empty(line, "tax_reason", path_reason))
        findings.extend(_explicit_empty(line, "tax_reason_code", path_code))
        if not _needs_reason(line):
            continue
        if (
            _usable_reason(line.get("tax_reason"))
            or _usable_reason_code(line.get("tax_reason_code"))
            or document_ok
        ):
            continue
        findings.append(_finding(
            "INV-035",
            "A 0% or exempt line is missing the tax exemption reason networks require.",
            "Add tax_reason or tax_reason_code on the line (or tax_exemption_reason on the invoice), or correct the tax percentage.",
            path_reason,
        ))
    return findings


def _needs_reason(line: dict[str, Any]) -> bool:
    # Zero-rated goods (category Z) carry no exemption reason (BR-Z-10).
    if normalize_tax_category(line.get("tax_category")) == "Z":
        return False
    if looks_like_exemption_category(line.get("tax_category")):
        return True
    tax = _number(line.get("tax_percent"))
    return tax is not None and tax == 0


def _explicit_empty(holder: dict[str, Any], key: str, path: str) -> list[dict[str, str]]:
    if key not in holder or holder.get(key) in (None,):
        return []
    value = holder.get(key)
    usable = _usable_reason_code(value) if key.endswith("_code") else _usable_reason(value)
    if usable:
        return []
    label = "Tax exemption reason code" if key.endswith("_code") else "Tax exemption reason"
    return [_finding(
        "INV-036",
        f"{label} is empty or not text.",
        f"Provide {key} as text, or omit it if the line is not 0% or exempt.",
        path,
    )]


def _usable_reason(value: Any) -> bool:
    return isinstance(value, str) and bool(value.strip())


def _usable_reason_code(value: Any) -> bool:
    if not isinstance(value, str) or not value.strip():
        return False
    compact = "".join(ch for ch in value.upper() if ch.isalnum() or ch == "-")
    return bool(compact)


def _number(value: Any) -> Decimal | None:
    return parse_decimal(value)


def _finding(rule: str, message: str, fix: str, path: str) -> dict[str, str]:
    return {"rule": rule, "message": message, "fix": fix, "path": path}


# INV-078 (a warning; the browser's tax.mjs inspectGermanVatRates since 2026-12-02, here since
# 2026-12-04): a German seller's standard-rated (S) line or VAT breakdown row at a rate Germany
# does not have. Germany's rates are 19 % and 7 % (5 % and 16 % for supplies from 1 July to
# 31 December 2020). steuersaetze-bench.mjs found three files every check passed: the reduced
# rate written as a fraction (0.07), a rate Germany does not have (5 %) and one blended rate for
# a mixed line (12.66 %). EN 16931 checks only that the rate is above zero (BR-S-05) and that the
# sums agree. A warning, not an error: special schemes (the § 24 UStG flat rates for farmers)
# invoice other rates, and the CLI lists a warning without failing the file (cli.py,
# NON_BLOCKING). Not a tax determination: which rate a supply takes is for the seller and their
# tax adviser. Messages match tax.mjs word for word (test_tax.py checks both).
_DE_RATES = frozenset({Decimal(7), Decimal(19)})
_DE_RATES_2020 = frozenset({Decimal(5), Decimal(16), Decimal(7), Decimal(19)})
_DATE_TEXT = re.compile(r"\d{4}-\d{2}-\d{2}")
_DE_VAT_ID = re.compile(r"DE\d{9}")


def _german_seller(invoice: dict[str, Any]) -> bool:
    seller = invoice.get("supplier")
    if seller is None:
        seller = invoice.get("seller")
    if not isinstance(seller, dict):
        return False
    country = seller.get("country")
    country = country.strip().upper() if isinstance(country, str) else ""
    if country:
        return country == "DE"
    vat_id = seller.get("vat_id")
    return isinstance(vat_id, str) and bool(_DE_VAT_ID.fullmatch("".join(vat_id.split()).upper()))


def _supply_date(invoice: dict[str, Any]) -> str | None:
    for key in ("delivery_date", "tax_point_date", "issue_date"):
        value = invoice.get(key)
        if isinstance(value, str) and _DATE_TEXT.fullmatch(value.strip()):
            return value.strip()
    return None


def _js_number(value: Decimal) -> str:
    """The rate as JavaScript prints a number: 7, 0.07, 12.66 (no trailing zeros, no exponent)."""
    return format(value.normalize(), "f")


def _as_percent(rate: Decimal) -> Decimal:
    """Math.round(rate * 10000) / 100 in tax.mjs: the fraction read as a percentage, to 2 places."""
    return (rate * 10000).quantize(Decimal(1), rounding=ROUND_HALF_UP) / 100


def inspect_german_vat_rates(invoice: Any) -> list[dict[str, str]]:
    """Return INV-078 warnings, one per distinct non-German S rate."""
    if not isinstance(invoice, dict) or not _german_seller(invoice):
        return []
    date = _supply_date(invoice)
    in_2020_cut = date is not None and "2020-07-01" <= date <= "2020-12-31"
    allowed = _DE_RATES_2020 if in_2020_cut else _DE_RATES
    seen: set[Decimal] = set()
    findings: list[dict[str, str]] = []

    def look(holder: Any, path: str) -> None:
        if not isinstance(holder, dict):
            return
        if normalize_tax_category(holder.get("tax_category")) != "S":
            return
        rate = parse_decimal(holder.get("tax_percent"))
        if rate is None or rate <= 0 or rate in allowed or rate in seen:
            return
        seen.add(rate)
        percent = _as_percent(rate)
        fraction = rate < 1 and percent in allowed
        shown, as_pct = _js_number(rate), _js_number(percent)
        named = "16 %, 5 % (1 July to 31 December 2020), 19 % or 7 %" if in_2020_cut else "19 % or 7 %"
        if fraction:
            message = (
                f"The VAT rate {shown} looks like {as_pct} % written as a fraction. EN 16931 reads BT-152 as a "
                f"percentage, so this line is taxed at {shown} %; the official rules check only that the sums "
                "agree, so the file passes with almost no VAT."
            )
            fix = (
                f"Write the rate as a percentage ({as_pct}, not {shown}) on the line and in the VAT breakdown, "
                "and recalculate the VAT."
            )
        else:
            message = (
                f"The VAT rate {shown} % on a standard-rated (S) item is not a German rate ({named}). The official "
                "rules check only that the rate is above zero and the sums agree, so the file passes, but the "
                "buyer cannot deduct VAT at a rate the law does not have. A line mixing items at 7 % and 19 % "
                "needs one line per rate, not a blended rate."
            )
            fix = (
                "Use 19 % or 7 % as the supply requires, splitting mixed items into one line per rate, so the VAT "
                "breakdown has one row per rate. If a special scheme applies (for example the § 24 UStG flat "
                "rates for farmers), keep the rate and note the scheme on the invoice."
            )
        findings.append({"rule": "INV-078", "message": message, "fix": fix, "path": path, "severity": "warning"})

    lines = invoice.get("lines")
    if isinstance(lines, list):
        for i, line in enumerate(lines):
            look(line, f"/lines/{i}/tax_percent")
    rows = invoice.get("tax_breakdown")
    if isinstance(rows, list):
        for i, row in enumerate(rows):
            look(row, f"/tax_breakdown/{i}/tax_percent")
    return findings
