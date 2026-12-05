"""INV-067: ZUGFeRD / Factur-X MINIMUM or BASIC WL between businesses in Germany.

Mirrors de-profile.mjs (ported from the paid edition 2026-11-30). Both profiles
are valid Factur-X and pass their own XSD, but the German tax administration
does not count them as an E-Rechnung: UStAE Abschnitt 14.1 Abs. 14 Satz 4, as
amended by the BMF letter of 15 October 2025, and the BMF's FAQ on the
E-Rechnung, question 7 (both read 2026-11-29). Such a file is a "sonstige
Rechnung", which German businesses may send each other only in the transition
(section 27 (38) UStG).

Raised when the seller is in Germany (country DE, or no country and a DE VAT
number) and the buyer is not shown outside it. A warning, not a failure: the
file is still a valid Factur-X. An observation about the file's profile, not a
legal determination.
"""

from __future__ import annotations

import re
from typing import Any

_PROFILE = re.compile(r"[:#](minimum|basicwl)$", re.I)
_NAMES = {"minimum": "MINIMUM", "basicwl": "BASIC WL"}


def _profile_of(invoice: dict[str, Any]) -> str:
    match = _PROFILE.search(str(invoice.get("specification_id") or "").strip())
    return match.group(1).lower() if match else ""


def _text(value: Any) -> str:
    return value.strip().upper() if isinstance(value, str) else ""


def _vat_country(party: dict[str, Any]) -> str:
    for field in ("vat_id", "tax_id"):
        compact = re.sub(r"[^A-Z0-9]", "", _text(party.get(field)))
        if re.match(r"^[A-Z]{2}", compact):
            return compact[:2]
    return ""


def _country_of(party: Any) -> str:
    """"DE", another two-letter code, or "" when the file states neither a country nor a VAT prefix."""
    if not isinstance(party, dict):
        return ""
    return _text(party.get("country")) or _vat_country(party)


def inspect_german_einvoice_profile(invoice: Any) -> list[dict[str, str]]:
    if not isinstance(invoice, dict):
        return []
    profile = _profile_of(invoice)
    if not profile:
        return []
    if _country_of(invoice.get("supplier")) != "DE":
        return []
    buyer = _country_of(invoice.get("customer"))
    if buyer and buyer != "DE":
        return []
    return [{
        "rule": "INV-067",
        "severity": "warning",
        "message": (
            f"This file is ZUGFeRD / Factur-X {_NAMES[profile]}. Between businesses in Germany the tax "
            "administration does not count the MINIMUM and BASIC WL profiles as an E-Rechnung (UStAE 14.1 (14), "
            "BMF letter of 15 October 2025): it is a \"sonstige Rechnung\", allowed only in the transition "
            "(supplies to 31 December 2026, or 2027 for an issuer with prior-year turnover up to 800,000 euro) "
            "and, as a file, only with the buyer's consent."
        ),
        "fix": (
            "Send the invoice as ZUGFeRD EN 16931 (COMFORT), EXTENDED or XRECHNUNG, or as an XRechnung; the same "
            "invoice software usually offers these profiles. The file is still a valid Factur-X."
        ),
        "path": "/specification_id",
    }]
